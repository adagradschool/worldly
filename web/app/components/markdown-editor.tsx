"use client";

import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import { useCallback, useState } from "react";

function editorToMarkdown(editor: ReturnType<typeof useEditor>): string {
  if (!editor) return "";
  const json = editor.getJSON();
  return jsonToMarkdown(json);
}

function jsonToMarkdown(node: Record<string, unknown>): string {
  if (!node) return "";
  const type = node.type as string;
  const content = node.content as Record<string, unknown>[] | undefined;
  const attrs = node.attrs as Record<string, unknown> | undefined;

  if (type === "doc") return (content ?? []).map(jsonToMarkdown).join("\n");

  if (type === "heading") {
    const level = (attrs?.level as number) ?? 2;
    const prefix = "#".repeat(level);
    const text = (content ?? []).map(inlineToText).join("");
    return `${prefix} ${text}\n`;
  }

  if (type === "paragraph") {
    const text = (content ?? []).map(inlineToText).join("");
    return `${text}\n`;
  }

  if (type === "taskList") {
    return (content ?? []).map(jsonToMarkdown).join("");
  }

  if (type === "taskItem") {
    const checked = (attrs?.checked as boolean) ?? false;
    const text = (content ?? [])
      .map((child) => {
        if ((child.type as string) === "paragraph") {
          return ((child.content as Record<string, unknown>[]) ?? []).map(inlineToText).join("");
        }
        return jsonToMarkdown(child);
      })
      .join("");
    return `- [${checked ? "x" : " "}] ${text}\n`;
  }

  if (type === "bulletList") {
    return (content ?? []).map((item) => {
      const text = ((item.content as Record<string, unknown>[]) ?? [])
        .map((child) => {
          if ((child.type as string) === "paragraph") {
            return ((child.content as Record<string, unknown>[]) ?? []).map(inlineToText).join("");
          }
          return jsonToMarkdown(child);
        })
        .join("");
      return `- ${text}\n`;
    }).join("");
  }

  if (type === "orderedList") {
    return (content ?? []).map((item, i) => {
      const text = ((item.content as Record<string, unknown>[]) ?? [])
        .map((child) => {
          if ((child.type as string) === "paragraph") {
            return ((child.content as Record<string, unknown>[]) ?? []).map(inlineToText).join("");
          }
          return jsonToMarkdown(child);
        })
        .join("");
      return `${i + 1}. ${text}\n`;
    }).join("");
  }

  return (content ?? []).map(jsonToMarkdown).join("");
}

function inlineToText(node: Record<string, unknown>): string {
  if (node.type === "text") {
    let text = node.text as string;
    const marks = node.marks as Array<{ type: string }> | undefined;
    if (marks) {
      for (const mark of marks) {
        if (mark.type === "bold") text = `**${text}**`;
        if (mark.type === "italic") text = `*${text}*`;
        if (mark.type === "code") text = `\`${text}\``;
      }
    }
    return text;
  }
  return "";
}

function markdownToHtml(md: string): string {
  // Simple markdown to HTML for tiptap initial content
  const lines = md.split("\n");
  const html: string[] = [];
  let inTaskList = false;
  let inBulletList = false;

  for (const line of lines) {
    const trimmed = line.trim();

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      if (inTaskList) { html.push("</ul>"); inTaskList = false; }
      if (inBulletList) { html.push("</ul>"); inBulletList = false; }
      const level = headingMatch[1].length;
      html.push(`<h${level}>${escapeHtml(headingMatch[2])}</h${level}>`);
      continue;
    }

    const taskMatch = trimmed.match(/^-\s\[([ xX])\]\s(.+)$/);
    if (taskMatch) {
      if (inBulletList) { html.push("</ul>"); inBulletList = false; }
      if (!inTaskList) { html.push('<ul data-type="taskList">'); inTaskList = true; }
      const checked = taskMatch[1].toLowerCase() === "x";
      html.push(`<li data-type="taskItem" data-checked="${checked}"><label><input type="checkbox" ${checked ? "checked" : ""}><span></span></label><div><p>${inlineMarkdown(taskMatch[2])}</p></div></li>`);
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (bulletMatch) {
      if (inTaskList) { html.push("</ul>"); inTaskList = false; }
      if (!inBulletList) { html.push("<ul>"); inBulletList = true; }
      html.push(`<li><p>${inlineMarkdown(bulletMatch[1])}</p></li>`);
      continue;
    }

    if (inTaskList) { html.push("</ul>"); inTaskList = false; }
    if (inBulletList) { html.push("</ul>"); inBulletList = false; }

    if (trimmed === "") continue;
    html.push(`<p>${inlineMarkdown(trimmed)}</p>`);
  }

  if (inTaskList) html.push("</ul>");
  if (inBulletList) html.push("</ul>");

  return html.join("");
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function inlineMarkdown(s: string): string {
  let result = escapeHtml(s);
  result = result.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  result = result.replace(/\*(.+?)\*/g, "<em>$1</em>");
  result = result.replace(/`(.+?)`/g, "<code>$1</code>");
  return result;
}

export function MarkdownEditor({
  content,
  slug,
  onSave,
}: {
  content: string;
  slug: string;
  onSave?: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      TaskList,
      TaskItem.configure({ nested: true }),
    ],
    content: markdownToHtml(content),
    editorProps: {
      attributes: {
        class: "tiptap-content",
      },
    },
  });

  const handleSave = useCallback(async () => {
    if (!editor || saving) return;
    setSaving(true);
    const md = editorToMarkdown(editor);
    await fetch("/api/state/artifact", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slug, content: md }),
    });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    onSave?.();
  }, [editor, slug, saving, onSave]);

  return (
    <div className="markdown-editor">
      <EditorContent editor={editor} />
      <div className="markdown-editor-footer">
        <button
          className="button secondary"
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
        >
          {saving ? "Saving..." : saved ? "Saved" : "Save"}
        </button>
      </div>
    </div>
  );
}
