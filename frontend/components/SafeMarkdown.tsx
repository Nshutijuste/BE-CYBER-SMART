import React from "react";

function isSafeHref(href: string): boolean {
  try {
    const url = new URL(href, "https://example.invalid");
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function renderInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /(\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    if (match[2] !== undefined && match[3] !== undefined) {
      const label = match[2];
      const href = match[3].trim();
      if (isSafeHref(href)) {
        nodes.push(
          <a
            key={key++}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#004181] underline decoration-[#004181]/40 underline-offset-2 hover:text-[#1e344f] dark:text-[#b2cde3] dark:decoration-[#b2cde3]/40 dark:hover:text-white"
          >
            {label}
          </a>,
        );
      } else {
        nodes.push(label);
      }
    } else if (match[4] !== undefined) {
      nodes.push(
        <strong key={key++} className="font-bold text-slate-900 dark:text-white">
          {match[4]}
        </strong>,
      );
    } else if (match[5] !== undefined) {
      nodes.push(
        <em key={key++} className="italic">
          {match[5]}
        </em>,
      );
    } else if (match[6] !== undefined) {
      nodes.push(
        <code
          key={key++}
          className="rounded-[3px] bg-slate-200/80 px-1.5 py-0.5 font-mono text-[0.9em] text-slate-900 dark:bg-white/10 dark:text-slate-100"
        >
          {match[6]}
        </code>,
      );
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

export default function SafeMarkdown({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let paragraphLines: string[] = [];
  let key = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul
        key={key++}
        className="my-4 list-disc space-y-2 pl-6 text-[16px] sm:text-[17px] leading-relaxed text-slate-700 dark:text-slate-200"
      >
        {listItems.map((item, idx) => (
          <li key={idx}>{renderInline(item)}</li>
        ))}
      </ul>,
    );
    listItems = [];
  };

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return;
    blocks.push(
      <p
        key={key++}
        className="my-3 text-[16px] sm:text-[17px] leading-relaxed text-slate-700 dark:text-slate-200"
      >
        {renderInline(paragraphLines.join(" "))}
      </p>,
    );
    paragraphLines = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      flushParagraph();
      continue;
    }

    if (line.startsWith("### ")) {
      flushList();
      flushParagraph();
      blocks.push(
        <h3
          key={key++}
          className="mt-6 mb-2 font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white"
        >
          {renderInline(line.slice(4))}
        </h3>,
      );
    } else if (line.startsWith("## ")) {
      flushList();
      flushParagraph();
      blocks.push(
        <h2
          key={key++}
          className="mt-7 mb-2.5 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white"
        >
          {renderInline(line.slice(3))}
        </h2>,
      );
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      flushParagraph();
      listItems.push(line.slice(2));
    } else {
      flushList();
      paragraphLines.push(line);
    }
  }

  flushList();
  flushParagraph();

  return <div className="space-y-1">{blocks}</div>;
}
