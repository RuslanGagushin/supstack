package com.supstack.vault

import android.app.Activity
import android.content.Intent
import android.database.Cursor
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import android.util.Base64
import android.webkit.WebView
import androidx.activity.result.ActivityResult
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.ScriptHandler
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.FileNotFoundException
import java.nio.ByteBuffer
import java.nio.charset.CharacterCodingException
import java.nio.charset.CodingErrorAction
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

@InvokeArg
class RootArgs {
    var root: String = ""
}

@InvokeArg
class PathArgs {
    var root: String = ""
    var path: String = ""
}

@InvokeArg
class RemoveDirArgs {
    var root: String = ""
    var path: String = ""
    var emptyOnly: Boolean = false
}

@InvokeArg
class MoveArgs {
    var root: String = ""
    var path: String = ""
    var to: String = ""
}

@InvokeArg
class ReadArgs {
    var root: String = ""
    var path: String = ""
    var binary: Boolean = false
}

@InvokeArg
class WriteArgs {
    var root: String = ""
    var path: String = ""
    var text: String? = null
    var base64: String? = null
}

private data class Doc(val id: String, val name: String, val isDir: Boolean, val mtime: Long, val size: Long)

/**
 * Vault access through the Storage Access Framework: the user picks the vault folder once
 * (ACTION_OPEN_DOCUMENT_TREE), the permission is kept across restarts, and every file is
 * addressed by its path relative to that folder ("Cards/Note.md").
 */
@TauriPlugin
class VaultPlugin(private val activity: Activity) : Plugin(activity) {
    private val io = Executors.newFixedThreadPool(4)
    private val ids = ConcurrentHashMap<String, String>() // "<root>\u0000<path>" -> document id
    private val createLock = Any()
    private val resolver get() = activity.contentResolver

    private val cols = arrayOf(
        Document.COLUMN_DOCUMENT_ID,
        Document.COLUMN_DISPLAY_NAME,
        Document.COLUMN_MIME_TYPE,
        Document.COLUMN_LAST_MODIFIED,
        Document.COLUMN_SIZE,
    )

    /** Runs file work off the UI thread and answers the call with its result or error. */
    private fun bg(invoke: Invoke, block: () -> JSObject) {
        io.execute {
            try {
                invoke.resolve(block())
            } catch (e: Exception) {
                invoke.reject(e.message ?: e.toString())
            } catch (e: OutOfMemoryError) {
                // a huge file must fail the call, not take the whole app down
                invoke.reject("out of memory")
            }
        }
    }

    // ---------- system bars

    private var insetsScript: ScriptHandler? = null
    private var lastInsets: Insets? = null
    private var lastIme = -1

    /**
     * Android 15+ draws the app edge to edge, under the status bar and the gesture bar, and the
     * WebView reports env(safe-area-inset-*) as 0. So the bar sizes are measured here and handed
     * to the page as CSS: on every new document, and on the current one whenever they change.
     */
    override fun load(webView: WebView) {
        super.load(webView)
        // the app was started by a share from another app ("Share to Supstack", spec TASK-6)
        activity.intent?.let { takeShare(it) }
        ViewCompat.setOnApplyWindowInsetsListener(webView) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            if (bars != lastInsets) {
                lastInsets = bars
                val d = v.resources.displayMetrics.density
                val js = insetsJs(bars.top / d, bars.right / d, bars.bottom / d, bars.left / d)
                if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
                    insetsScript?.remove()
                    insetsScript = WebViewCompat.addDocumentStartJavaScript(webView, js, setOf("*"))
                }
                webView.evaluateJavascript(js, null)
            }
            // the on-screen keyboard lies over the page (edge to edge, the WebView keeps its size and
            // window.visualViewport does not shrink): its height goes to the page, which ends the note
            // above it so the keyboard bar rides on it (ui/keypad.js, spec UI-12)
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
            if (ime != lastIme) {
                lastIme = ime
                val px = ime / v.resources.displayMetrics.density
                webView.evaluateJavascript("window.__snKeyboard && window.__snKeyboard($px)", null)
            }
            insets
        }
        ViewCompat.requestApplyInsets(webView)
    }

    /** Text or a link shared from another app, kept until the page asks for it (take_shared). */
    @Volatile private var shared: JSObject? = null

    /** A share that comes while the app is running. */
    override fun onNewIntent(intent: Intent) {
        takeShare(intent)
    }

    /** Reopened from Recents after the process was gone: Android hands back the intent that first started the task,
     *  whose share was already taken, so it must not be taken again. */
    private fun fromHistory(intent: Intent) = (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0

    private fun takeShare(intent: Intent) {
        if (fromHistory(intent)) return
        if (intent.action != Intent.ACTION_SEND || intent.type?.startsWith("text/") != true) return
        val text = intent.getStringExtra(Intent.EXTRA_TEXT)
        val subject = intent.getStringExtra(Intent.EXTRA_SUBJECT)
        if (text.isNullOrBlank() && subject.isNullOrBlank()) return
        shared = JSObject().apply { put("text", text ?: ""); put("subject", subject ?: "") }
        // read once: an activity that is recreated (a rotation) must not offer it again
        intent.action = Intent.ACTION_MAIN
    }

    @Command
    fun take_shared(invoke: Invoke) {
        val s = shared
        shared = null
        invoke.resolve(s ?: JSObject())
    }

    private fun insetsJs(top: Float, right: Float, bottom: Float, left: Float): String {
        val css = """
            :root { --sn-inset-top: ${top}px; --sn-inset-right: ${right}px; --sn-inset-bottom: ${bottom}px; --sn-inset-left: ${left}px; }
            #app { padding: calc(10px + var(--sn-inset-top)) max(16px, var(--sn-inset-right)) var(--sn-inset-bottom) max(16px, var(--sn-inset-left)) !important; }
            .notice-container { top: calc(var(--size-4-4) + var(--sn-inset-top)) !important; }
            .sn-welcome { padding-top: calc(var(--size-4-4) + var(--sn-inset-top)) !important; padding-bottom: calc(var(--size-4-4) + var(--sn-inset-bottom)) !important; }
            .sn-welcome-corner { top: calc(var(--size-4-3) + var(--sn-inset-top)) !important; right: calc(var(--size-4-3) + var(--sn-inset-right)) !important; }
            @media (max-width: 820px) {
              #app { padding: var(--sn-inset-top) calc(8px + var(--sn-inset-right)) var(--sn-inset-bottom) calc(8px + var(--sn-inset-left)) !important; }
              .sn-side { padding-top: calc(14px + var(--sn-inset-top)) !important; padding-bottom: calc(16px + var(--sn-inset-bottom)) !important; padding-left: calc(12px + var(--sn-inset-left)) !important; }
            }
        """.trimIndent().replace("\n", " ").replace("'", "\\'")
        return """
            (function () {
              var put = function () {
                var s = document.getElementById('sn-insets');
                if (!s) { s = document.createElement('style'); s.id = 'sn-insets'; (document.head || document.documentElement).appendChild(s); }
                s.textContent = '$css';
              };
              if (document.documentElement) put(); else document.addEventListener('DOMContentLoaded', put);
            })();
        """.trimIndent()
    }

    // ---------- picking the vault

    @Command
    fun pick(invoke: Invoke) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
        intent.addFlags(
            Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
                Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION or Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
        )
        startActivityForResult(invoke, intent, "pickResult")
    }

    @ActivityCallback
    fun pickResult(invoke: Invoke, result: ActivityResult) {
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            invoke.resolve(JSObject())
            return
        }
        bg(invoke) {
            resolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            val root = uri.toString()
            val name = query(root, rootId(root))?.name
                ?: uri.lastPathSegment?.substringAfterLast(':')?.substringAfterLast('/')
                ?: "Vault"
            JSObject().apply {
                put("root", root)
                put("name", name)
            }
        }
    }

    // ---------- helpers

    private fun tree(root: String): Uri = Uri.parse(root)
    private fun rootId(root: String): String = DocumentsContract.getTreeDocumentId(tree(root))
    private fun docUri(root: String, id: String): Uri = DocumentsContract.buildDocumentUriUsingTree(tree(root), id)
    private fun key(root: String, path: String) = root + "\u0000" + path

    private fun docFrom(c: Cursor) = Doc(
        id = c.getString(0),
        name = c.getString(1) ?: "",
        isDir = c.getString(2) == Document.MIME_TYPE_DIR,
        mtime = if (c.isNull(3)) 0L else c.getLong(3),
        size = if (c.isNull(4)) 0L else c.getLong(4),
    )

    private fun query(root: String, id: String): Doc? = try {
        resolver.query(docUri(root, id), cols, null, null, null)?.use { c -> if (c.moveToFirst()) docFrom(c) else null }
    } catch (e: Exception) {
        null
    }

    private fun children(root: String, id: String): List<Doc> {
        val out = ArrayList<Doc>()
        resolver.query(DocumentsContract.buildChildDocumentsUriUsingTree(tree(root), id), cols, null, null, null)?.use { c ->
            while (c.moveToNext()) out.add(docFrom(c))
        }
        return out
    }

    private fun segments(path: String): List<String> {
        val segs = path.split('/').filter { it.isNotEmpty() && it != "." }
        if (segs.any { it == ".." }) throw IllegalArgumentException("invalid path: $path")
        return segs
    }

    /** Document id of a vault-relative path, or null when it doesn't exist. */
    private fun find(root: String, path: String): String? {
        val segs = segments(path)
        if (segs.isEmpty()) return if (query(root, rootId(root)) != null) rootId(root) else null
        val full = segs.joinToString("/")
        ids[key(root, full)]?.let { cached ->
            if (query(root, cached) != null) return cached
            forget(root, full)
        }
        var id = rootId(root)
        var prefix = ""
        for (seg in segs) {
            val next = if (prefix.isEmpty()) seg else "$prefix/$seg"
            var found = ids[key(root, next)]
            if (found == null) {
                val parentPrefix = prefix
                for (kid in children(root, id)) {
                    val p = if (parentPrefix.isEmpty()) kid.name else "$parentPrefix/${kid.name}"
                    ids[key(root, p)] = kid.id
                    if (kid.name == seg) found = kid.id
                }
            }
            if (found == null) return null
            id = found
            prefix = next
        }
        return id
    }

    private fun forget(root: String, path: String) {
        val k = key(root, path)
        ids.keys.removeIf { it == k || it.startsWith("$k/") }
    }

    /** Creates missing folders along the way and returns the id of the last one. */
    private fun ensureDir(root: String, segs: List<String>): String = synchronized(createLock) {
        var id = rootId(root)
        var prefix = ""
        for (seg in segs) {
            val next = if (prefix.isEmpty()) seg else "$prefix/$seg"
            val existing = find(root, next)
            id = if (existing != null) {
                existing
            } else {
                val uri = DocumentsContract.createDocument(resolver, docUri(root, id), Document.MIME_TYPE_DIR, seg)
                    ?: throw FileNotFoundException("can't create folder $next")
                val newId = DocumentsContract.getDocumentId(uri)
                ids[key(root, next)] = newId
                newId
            }
            prefix = next
        }
        id
    }

    // ---------- commands

    @Command
    fun list(invoke: Invoke) {
        val a = invoke.parseArgs(RootArgs::class.java)
        bg(invoke) {
            val items = JSArray()
            fun walk(id: String, prefix: String) {
                for (d in children(a.root, id)) {
                    if (d.name.startsWith(".") && (d.name != ".gitkeep" || d.isDir)) continue
                    val p = if (prefix.isEmpty()) d.name else "$prefix/${d.name}"
                    ids[key(a.root, p)] = d.id
                    items.put(JSObject().apply {
                        put("path", p)
                        put("mtime", d.mtime)
                        put("size", d.size)
                        put("directory", d.isDir)
                    })
                    if (d.isDir) walk(d.id, p)
                }
            }
            walk(rootId(a.root), "")
            JSObject().apply { put("items", items) }
        }
    }

    @Command
    fun read(invoke: Invoke) {
        val a = invoke.parseArgs(ReadArgs::class.java)
        bg(invoke) {
            val id = find(a.root, a.path) ?: throw FileNotFoundException("not found: ${a.path}")
            val bytes = resolver.openInputStream(docUri(a.root, id))?.use { it.readBytes() }
                ?: throw FileNotFoundException("can't read ${a.path}")
            val meta = query(a.root, id)
            JSObject().apply {
                put("data", if (a.binary) Base64.encodeToString(bytes, Base64.NO_WRAP) else utf8(bytes, a.path))
                put("mtime", meta?.mtime ?: 0L)
                put("size", bytes.size.toLong())
            }
        }
    }

    @Command
    fun write(invoke: Invoke) {
        val a = invoke.parseArgs(WriteArgs::class.java)
        bg(invoke) {
            val segs = segments(a.path)
            if (segs.isEmpty()) throw IllegalArgumentException("empty path")
            val bytes = a.text?.toByteArray(Charsets.UTF_8) ?: Base64.decode(a.base64 ?: "", Base64.DEFAULT)
            val id = find(a.root, a.path) ?: synchronized(createLock) {
                find(a.root, a.path) ?: createFile(a.root, segs)
            }
            val uri = docUri(a.root, id)
            // "wt" truncates; a few providers only know "w"
            val out = try { resolver.openOutputStream(uri, "wt") } catch (e: Exception) { null }
                ?: resolver.openOutputStream(uri, "w")
                ?: throw FileNotFoundException("can't write ${a.path}")
            out.use { it.write(bytes) }
            JSObject().apply { put("mtime", query(a.root, id)?.mtime ?: System.currentTimeMillis()) }
        }
    }

    /** The text of a note; refuses bytes that are not UTF-8, which a lenient decoding would replace and the next save would lose. */
    private fun utf8(bytes: ByteArray, path: String): String = try {
        Charsets.UTF_8.newDecoder()
            .onMalformedInput(CodingErrorAction.REPORT)
            .onUnmappableCharacter(CodingErrorAction.REPORT)
            .decode(ByteBuffer.wrap(bytes))
            .toString()
    } catch (e: CharacterCodingException) {
        throw IllegalArgumentException("$path is not UTF-8 text")
    }

    private fun createFile(root: String, segs: List<String>): String {
        val parent = ensureDir(root, segs.dropLast(1))
        // octet-stream keeps the name exactly as given (a text MIME type can make providers append an extension)
        val uri = DocumentsContract.createDocument(resolver, docUri(root, parent), "application/octet-stream", segs.last())
            ?: throw FileNotFoundException("can't create ${segs.joinToString("/")}")
        val id = DocumentsContract.getDocumentId(uri)
        ids[key(root, segs.joinToString("/"))] = id
        return id
    }

    @Command
    fun remove(invoke: Invoke) {
        val a = invoke.parseArgs(PathArgs::class.java)
        bg(invoke) {
            val id = find(a.root, a.path)
            if (id != null) {
                check(DocumentsContract.deleteDocument(resolver, docUri(a.root, id))) { "can't delete ${a.path}" }
                forget(a.root, segments(a.path).joinToString("/"))
            }
            JSObject()
        }
    }

    @Command
    fun remove_dir(invoke: Invoke) {
        val a = invoke.parseArgs(RemoveDirArgs::class.java)
        bg(invoke) {
            synchronized(createLock) {
                val segs = segments(a.path)
                val id = if (segs.isEmpty()) null else find(a.root, a.path)
                if (id != null && (!a.emptyOnly || children(a.root, id).isEmpty())) {
                    check(query(a.root, id)?.isDir == true) { "not a folder: ${a.path}" }
                    check(DocumentsContract.deleteDocument(resolver, docUri(a.root, id))) { "can't delete ${a.path}" }
                    forget(a.root, segs.joinToString("/"))
                }
            }
            JSObject()
        }
    }

    @Command
    fun move_path(invoke: Invoke) {
        val a = invoke.parseArgs(MoveArgs::class.java)
        bg(invoke) {
            synchronized(createLock) {
                val from = segments(a.path)
                val to = segments(a.to)
                require(from.isNotEmpty() && to.isNotEmpty() && to.take(from.size) != from) { "invalid move: ${a.path} → ${a.to}" }
                val oldParent = find(a.root, from.dropLast(1).joinToString("/")) ?: throw FileNotFoundException(a.path)
                val newParent = find(a.root, to.dropLast(1).joinToString("/")) ?: throw FileNotFoundException(a.to)
                val source = children(a.root, oldParent).firstOrNull { it.name == from.last() } ?: throw FileNotFoundException(a.path)
                check(children(a.root, newParent).none { it.name.equals(to.last(), ignoreCase = true) && it.id != source.id }) { "already exists: ${a.to}" }
                val uri = docUri(a.root, source.id)
                try {
                    if (oldParent == newParent) {
                        val renamed = DocumentsContract.renameDocument(resolver, uri, to.last())
                            ?: throw FileNotFoundException("can't rename ${a.path}")
                        check(query(a.root, DocumentsContract.getDocumentId(renamed))?.name == to.last()) { "provider changed the requested name: ${a.to}" }
                    } else {
                        val moved = if (from.last() == to.last()) {
                            try {
                                DocumentsContract.moveDocument(resolver, uri, docUri(a.root, oldParent), docUri(a.root, newParent))
                            } catch (_: UnsupportedOperationException) {
                                null
                            }
                        } else null
                        if (moved == null) {
                            copyDocument(a.root, source, newParent, to.last())
                            // Only delete the source after the entire copy succeeded. On failure both copies remain.
                            check(DocumentsContract.deleteDocument(resolver, uri)) { "copied but can't remove ${a.path}" }
                        }
                    }
                } finally {
                    forget(a.root, from.joinToString("/"))
                    forget(a.root, to.joinToString("/"))
                }
            }
            JSObject()
        }
    }

    private fun copyDocument(root: String, source: Doc, parent: String, name: String) {
        val dest = DocumentsContract.createDocument(
            resolver, docUri(root, parent), if (source.isDir) Document.MIME_TYPE_DIR else "application/octet-stream", name,
        ) ?: throw FileNotFoundException("can't copy $name")
        val id = DocumentsContract.getDocumentId(dest)
        try {
            check(query(root, id)?.name == name) { "provider changed the requested name: $name" }
            if (source.isDir) {
                for (child in children(root, source.id)) copyDocument(root, child, id, child.name)
            } else {
                val input = resolver.openInputStream(docUri(root, source.id)) ?: throw FileNotFoundException(source.name)
                input.use { bytes ->
                    val output = resolver.openOutputStream(dest) ?: throw FileNotFoundException(name)
                    output.use { bytes.copyTo(it) }
                }
            }
        } catch (e: Exception) {
            try { DocumentsContract.deleteDocument(resolver, dest) } catch (_: Exception) { /* preserve source */ }
            throw e
        }
    }

    @Command
    fun list_dir(invoke: Invoke) {
        val a = invoke.parseArgs(PathArgs::class.java)
        bg(invoke) {
            val names = JSArray()
            val id = find(a.root, a.path) ?: throw FileNotFoundException("not found: ${a.path}")
            for (d in children(a.root, id)) if (!d.isDir) names.put(d.name)
            JSObject().apply { put("names", names) }
        }
    }

    @Command
    fun exists(invoke: Invoke) {
        val a = invoke.parseArgs(PathArgs::class.java)
        bg(invoke) {
            val found = try { find(a.root, a.path) != null } catch (e: SecurityException) { false }
            JSObject().apply { put("value", found) }
        }
    }
}
