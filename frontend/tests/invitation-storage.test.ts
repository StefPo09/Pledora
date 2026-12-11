import { beforeEach, describe, expect, it } from "vitest";
import {
  clearPendingInvitation, isValidInvitationToken, loadPendingInvitation, savePendingInvitation, tokenFromHash, type StorageLike,
} from "@/lib/invitation-storage";

const TOKEN = "A".repeat(43);
let store: Map<string, string>;
let storage: StorageLike;
beforeEach(() => {
  store = new Map();
  storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) };
});

describe("invitation token storage", () => {
  it("round-trips and clears", () => {
    expect(savePendingInvitation(storage, TOKEN, 1000)).toBe(true);
    expect(loadPendingInvitation(storage, 2000)).toBe(TOKEN);
    clearPendingInvitation(storage);
    expect(loadPendingInvitation(storage, 2000)).toBeNull();
  });
  it("expires after one hour and removes the stale entry", () => {
    savePendingInvitation(storage, TOKEN, 0);
    expect(loadPendingInvitation(storage, 60 * 60 * 1000)).toBe(TOKEN);
    expect(loadPendingInvitation(storage, 60 * 60 * 1000 + 1)).toBeNull();
    expect(store.size).toBe(0);
  });
  it("refuses malformed tokens and discards corrupt storage", () => {
    expect(savePendingInvitation(storage, "short")).toBe(false);
    expect(savePendingInvitation(storage, "<script>alert(1)</script>".padEnd(30, "x"))).toBe(false);
    store.set("pledora:pending-invitation", "{not json");
    expect(loadPendingInvitation(storage)).toBeNull();
    expect(store.size).toBe(0);
    store.set("pledora:pending-invitation", JSON.stringify({ token: "bad token!", savedAt: Date.now() }));
    expect(loadPendingInvitation(storage)).toBeNull();
  });
  it("survives a storage that throws (private mode)", () => {
    const broken: StorageLike = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); }, removeItem: () => { throw new Error("x"); } };
    expect(savePendingInvitation(broken, TOKEN)).toBe(false);
    expect(loadPendingInvitation(broken)).toBeNull();
  });
  it("reads the token from the URL fragment only when well-formed", () => {
    expect(tokenFromHash(`#token=${TOKEN}`)).toBe(TOKEN);
    expect(tokenFromHash("#token=short")).toBeNull();
    expect(tokenFromHash("")).toBeNull();
    expect(tokenFromHash("#other=1")).toBeNull();
    expect(isValidInvitationToken(undefined)).toBe(false);
  });
});
