// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import type { ReactNode } from "react";

/** One block of a legal document. Text may contain [label](href) links; bare emails become mailto links. */
export type LegalBlock =
  | { h2: string; id?: string }
  | { h3: string; id?: string }
  | { p: string }
  | { ul: string[] };

export type LegalDocumentData = {
  version: string;
  effective: string;
  blocks: LegalBlock[];
};

const INLINE = /\[([^\]]+)\]\(([^)\s]+)\)|([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;

function renderInline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const m of text.matchAll(INLINE)) {
    const start = m.index ?? 0;
    if (start > last) out.push(text.slice(last, start));
    if (m[1] && m[2]) {
      const href = m[2];
      out.push(
        href.startsWith("/") ? (
          <Link key={key++} href={href} className="underline">
            {m[1]}
          </Link>
        ) : (
          <a key={key++} href={href} className="underline" rel="noopener noreferrer">
            {m[1]}
          </a>
        ),
      );
    } else if (m[3]) {
      out.push(
        <a key={key++} href={`mailto:${m[3]}`} className="underline">
          {m[3]}
        </a>,
      );
    }
    last = start + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function LegalDocument({ doc }: { doc: LegalDocumentData }) {
  return (
    <>
      <p className="text-sm text-slate-500">
        Version {doc.version} · Effective {doc.effective}
      </p>
      {doc.blocks.map((block, i) => {
        if ("h2" in block)
          return (
            <h2 key={i} id={block.id} className="text-xl font-semibold text-slate-900">
              {block.h2}
            </h2>
          );
        if ("h3" in block)
          return (
            <h3 key={i} id={block.id} className="text-base font-semibold text-slate-900">
              {block.h3}
            </h3>
          );
        if ("ul" in block)
          return (
            <ul key={i} className="list-disc space-y-2 pl-6">
              {block.ul.map((item, j) => (
                <li key={j}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        return <p key={i}>{renderInline(block.p)}</p>;
      })}
    </>
  );
}
