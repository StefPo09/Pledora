import { describe, expect, it } from "vitest";
import { escapeLike } from "../src/sponsors/prisma-store.js";

describe("escapeLike", () => {
  it("escapes wildcards and the escape character", () => {
    expect(escapeLike("100%")).toBe("100\\%");
    expect(escapeLike("a_b")).toBe("a\\_b");
    expect(escapeLike("back\\slash")).toBe("back\\\\slash");
    expect(escapeLike("%_\\")).toBe("\\%\\_\\\\");
  });
  it("leaves ordinary text untouched", () => {
    expect(escapeLike("Acme Bank, S.R.L. (RO)")).toBe("Acme Bank, S.R.L. (RO)");
  });
});
