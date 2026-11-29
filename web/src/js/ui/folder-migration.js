/* =========================================================
   Settings › Notebooks › Move into folders…: what will move and change, then the move itself
   (services/migrate-folders.js). Git sync first, when it is set up, so the vault as it was is a commit.
   ========================================================= */
import { t } from "../core/i18n.js";
import { vault } from "../services/state.js";
import { DROPPED_FIELDS, folderPlan, migrateToFolders } from "../services/migrate-folders.js";
import { runSync, sync, syncConfigured } from "../services/sync.js";
import { h } from "./dom.js";
import { notice, openLayer } from "./ui.js";
import { loadVault } from "./shell.js";

const SHOWN = 300;

export function openFolderMigration() {
  const plan = folderPlan();
  const tagged = [...plan.tags.values()].reduce((n, ts) => n + ts.length, 0);
  const facts = [
    t("migNotebooks", { n: plan.notebooks.length }),
    t("migMoves", { n: plan.moves.size }),
    tagged ? t("migTags", { n: tagged }) : null,
    plan.links ? t("migLinks", { n: plan.links }) : null,
    t("migFields", { fields: DROPPED_FIELDS.join(", ") }),
    plan.cut.length ? t("migCut", { n: plan.cut.length }) : null,
    t("migBackup"),
    syncConfigured() ? t("migSync") : null,
  ].filter(Boolean);
  const moves = [...plan.moves].sort((a, b) => a[1].localeCompare(b[1]));
  const list = h("ul", { cls: "sn-mig-list" }, moves.slice(0, SHOWN).map(([from, to]) => h("li", {}, h("span", { cls: "sn-mig-to", text: to }), h("span", { cls: "sn-mig-from", text: "← " + from }))));
  if (moves.length > SHOWN) list.append(h("li", { cls: "sn-mig-more", text: t("migMore", { n: moves.length - SHOWN }) }));
  const ok = h("button", { cls: "is-primary", text: t("migGo") });
  const panel = h("div", { cls: "modal sn-mig" },
    h("div", { cls: "modal-title", text: t("migTitle") }),
    h("ul", { cls: "modal-text sn-mig-facts" }, facts.map((f) => h("li", { text: f }))),
    moves.length ? list : null,
    h("div", { cls: "modal-buttons" }, h("button", { text: t("close"), onClick: () => close() }), ok));
  const close = openLayer(panel);
  ok.addEventListener("click", async () => {
    ok.disabled = true;
    ok.textContent = t("migRunning");
    try {
      if (syncConfigured()) {
        await runSync({ quiet: true });
        if (sync.error) { notice(t("migSyncFailed", { msg: sync.error })); close(); return; }
      }
      // the vault may have changed while the dialog was open (a sync pulls): the plan is made again just before writing
      const r = await migrateToFolders(folderPlan());
      close();
      await loadVault(vault.fs);
      notice(t("migDone", { n: r.touched, backup: r.backup }));
    } catch (e) {
      close();
      notice(t("migFailed", { msg: String(e?.message || e) }));
    }
  });
  setTimeout(() => ok.focus(), 0);
}
