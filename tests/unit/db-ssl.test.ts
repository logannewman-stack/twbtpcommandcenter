import { describe, expect, it } from "vitest";
import { sslFor } from "@/lib/db-ssl";

describe("sslFor", () => {
  it("encrypts any database that is not on this machine", () => {
    expect(sslFor("postgres://postgres.abc:pw@aws-0-us-east-1.pooler.supabase.com:6543/postgres")).toBe("require");
  });
  it("leaves a local database alone", () => {
    expect(sslFor("postgres://lounge:lounge@localhost:5432/owners_lounge")).toBe(false);
    expect(sslFor("postgres://lounge:lounge@127.0.0.1:5432/owners_lounge")).toBe(false);
  });
  it("follows the connection string when it names an sslmode", () => {
    expect(sslFor("postgres://u:p@db.example.com/x?sslmode=disable")).toBe(false);
  });
});
