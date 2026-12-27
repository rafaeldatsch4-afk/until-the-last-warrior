import { doc, getDocFromServer } from "firebase/firestore";
import { auth, db } from "../../firebase/init";
import { accountSession } from "./AccountSession";
import type { GameStateSave } from "./CloudSave";

export type AccountBootstrap = {
  uid: string | null;
  profile: Record<string, any> | null;
  progress: GameStateSave | null;
  verified: boolean;
};
let startup: Promise<AccountBootstrap> | undefined;
function withDeadline<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Tempo de conexão excedido")), ms);
    promise.then(v => { clearTimeout(timeout); resolve(v); }, e => { clearTimeout(timeout); reject(e); });
  });
}
export function prepareAccount(): Promise<AccountBootstrap> {
  if (!startup) startup = (async () => {
    await auth.authStateReady();
    const uid = auth.currentUser?.uid ?? null;
    accountSession.start(uid);
    if (!uid) return { uid, profile: null, progress: null, verified: false };
    try {
      const [profile, progress] = await withDeadline(Promise.all([
        getDocFromServer(doc(db, "users", uid)),
        getDocFromServer(doc(db, "users", uid, "save", "progress")),
      ]), 9000);
      if (auth.currentUser?.uid !== uid) throw new Error("Conta alterada durante a leitura");
      return { uid, profile: profile.data() ?? null, progress: (progress.data() as GameStateSave) ?? null, verified: profile.exists() };
    } catch {
      // Never upload a default/guest save after a failed cloud read.
      return { uid, profile: null, progress: null, verified: false };
    }
  })();
  return startup;
}
let snapshot: AccountBootstrap | undefined;
export async function initializeAccount() { snapshot = await prepareAccount(); return snapshot; }
export function initialAccountData() { return snapshot; }
