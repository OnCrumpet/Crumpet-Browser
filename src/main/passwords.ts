// The saved sign-ins on this machine (Hard rule 10). Each password is
// encrypted by the system's keyring before it touches the disk and is only
// ever decrypted to be handed to the page it was saved at, when the person
// asks. The file is passwords.json in Crumpet Browser's own folder, readable only
// by the person; nothing here is logged, synced or sent anywhere.
import {
  addLogin,
  emptyVault,
  listLogins,
  parseVault,
  removeLogin,
  setNever,
  usersAt,
  type Vault,
} from '../shared/passwords';
import { forgetBroken, readJson, writeJson } from './store';

/** The system's keyring, as Electron's safeStorage gives it. A stand-in is used by the unit tests. */
export interface Keyring {
  /** False when the system has no keyring: then nothing is saved at all. */
  available: () => Promise<boolean>;
  /** Throws when the result would not be protected by the keyring. */
  encrypt: (text: string) => Promise<Buffer>;
  decrypt: (secret: Buffer) => Promise<string>;
}

/** The vault in memory and on disk. Only `save` and `reveal` ever hold a password in the clear. */
export class Passwords {
  private vault: Vault = emptyVault();
  private ok = false;
  /** Done when the keyring has been asked whether it is there. */
  readonly ready: Promise<void>;

  constructor(
    private readonly file: string,
    private readonly keyring: Keyring,
    /** Told when the file is there and cannot be read: the start is then with nothing saved. */
    onProblem?: (why: string) => void,
  ) {
    this.vault = parseVault(readJson(file, onProblem));
    this.ready = Promise.resolve()
      .then(() => keyring.available())
      .then(
        (ok) => void (this.ok = ok === true),
        () => undefined,
      );
  }

  /** Whether the system has a keyring. False until `ready`. */
  available(): boolean {
    return this.ok;
  }

  /** False when it could not be written: the list then stays as it is on the disk, and the person is told. */
  private write(next: Vault): boolean {
    if (!writeJson(this.file, next, { irreplaceable: true, mode: 0o600 })) return false;
    this.vault = next;
    return true;
  }

  /** The user names saved for a place, newest first. */
  users(place: string | null): string[] {
    return usersAt(this.vault, place);
  }

  /** The places the person said never to offer for. */
  never(): string[] {
    return [...this.vault.never];
  }

  /** Every saved sign-in, for Settings. No passwords. */
  list(): Array<{ place: string; site: string; user: string }> {
    return listLogins(this.vault);
  }

  /** Keeps a sign-in. False when there is no keyring or no room, or the file could not be written. */
  async save(place: string, user: string, password: string, now: number): Promise<boolean> {
    await this.ready;
    if (!this.available()) return false;
    let secret: string;
    try {
      secret = (await this.keyring.encrypt(password)).toString('base64');
    } catch {
      return false;
    }
    const next = addLogin(this.vault, place, user, secret, now);
    if (!next) return false;
    return this.write(next);
  }

  /** The password saved for a user at a place, or null. The only way a password leaves the vault. */
  async reveal(place: string | null, user: string): Promise<string | null> {
    await this.ready;
    const login = place ? (this.vault.sites[place] ?? []).find((l) => l.user === user) : undefined;
    if (!login || !this.available()) return null;
    try {
      return await this.keyring.decrypt(Buffer.from(login.secret, 'base64'));
    } catch {
      return null;
    }
  }

  // Each of these is false when it could not be written down.
  remove(place: string, user: string): boolean {
    return this.write(removeLogin(this.vault, place, user));
  }

  setNever(place: string, never: boolean): boolean {
    return this.write(setNever(this.vault, place, never));
  }

  removeAll(): boolean {
    if (!this.write(emptyVault())) return false;
    // One that could not be read, and was kept beside it, holds passwords too.
    forgetBroken(this.file);
    return true;
  }
}
