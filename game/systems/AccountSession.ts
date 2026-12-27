// Local saves belong to the signed-in Firebase UID, never to a username or to
// the previously active account. The legacy save remains intact for guests.
export const accountSaveKey = (uid: string | null) =>
  uid ? `utlw_save_v2_account_${encodeURIComponent(uid)}` : "utlw_save_v1";

export class AccountSession {
  uid: string | null | undefined = undefined;
  ready = false;
  transitioning = false;
  start(uid: string | null) {
    this.uid = uid;
    this.ready = false;
    this.transitioning = false;
  }
  finish(uid: string | null, cloudVerified: boolean) {
    if (this.uid === uid) this.ready = cloudVerified;
  }
  matches(uid: string | null) { return this.uid === uid && !this.transitioning; }
  canSync(uid: string | null | undefined) {
    return !!uid && this.ready && this.matches(uid);
  }
  beginTransition() { this.transitioning = true; }
  cancelTransition() { this.transitioning = false; }
  get storageKey() { return accountSaveKey(this.uid ?? null); }
}
export const accountSession = new AccountSession();
