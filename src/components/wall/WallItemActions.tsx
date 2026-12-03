"use client";

import { useTransition } from "react";
import { deleteWallItem, hideWallItem } from "@/app/actions/wall";

export function WallItemActions({ id, mine, admin, hidden }: { id: string; mine: boolean; admin: boolean; hidden: boolean }) {
  const [pending, start] = useTransition();
  return (
    <span className="row" style={{ gap: 0 }}>
      {admin && (
        <button className="btn btn--quiet btn--small" type="button" disabled={pending} onClick={() => start(() => hideWallItem(id, !hidden))}>
          {hidden ? "Show again" : "Hide"}
        </button>
      )}
      {(mine || admin) && (
        <button className="btn btn--quiet btn--small" type="button" disabled={pending} onClick={() => confirm("Take this off the Wall?") && start(() => deleteWallItem(id))}>
          {mine ? "Delete" : "Remove"}
        </button>
      )}
    </span>
  );
}
