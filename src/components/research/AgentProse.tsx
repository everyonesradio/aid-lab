import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";

import { RefTag } from "@/components/ui/RefTag";

const CODE = /\[?\b([CHQXPAK]-\d{3,6})\b\]?/g;

/** Turns cited record codes into links the renderer can swap for RefTags. */
function linkRefs(markdown: string): string {
  // Leave fenced and inline code alone.
  return markdown
    .split(/(```[\s\S]*?```|`[^`\n]*`)/g)
    .map((part, i) =>
      i % 2 ? part : part.replace(CODE, (_m, code: string) => `[${code}](ref:${code})`),
    )
    .join("");
}

/** The agent's voice: sans, markdown, with cited records as live tags. */
export function AgentProse({
  children,
  streaming = false,
}: {
  children: string;
  streaming?: boolean;
}) {
  return (
    <div className={`prose-lab ${streaming ? "caret" : ""}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={(url) => (url.startsWith("ref:") ? url : defaultUrlTransform(url))}
        components={{
          a: ({ href, children: label }) =>
            href?.startsWith("ref:") ? (
              <RefTag code={href.slice(4)} />
            ) : (
              <a href={href} target="_blank" rel="noreferrer noopener">
                {label}
              </a>
            ),
        }}
      >
        {linkRefs(children)}
      </ReactMarkdown>
    </div>
  );
}
