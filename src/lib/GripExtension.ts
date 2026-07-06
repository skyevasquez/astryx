import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

/**
 * Tiptap extension that renders a grip handle (⋮⋮) on hover for each block.
 * Clicking the grip opens a block action menu.
 */
export const GripExtension = Extension.create({
  name: "grip",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("grip"),
        props: {
          decorations(state) {
            const { doc, selection } = state;
            const decorations: Decoration[] = [];
            doc.descendants((node, pos) => {
              if (node.type.name === "paragraph" || 
                  node.type.name === "heading" ||
                  node.type.name === "bulletList" ||
                  node.type.name === "orderedList" ||
                  node.type.name === "taskList" ||
                  node.type.name === "blockquote" ||
                  node.type.name === "codeBlock") {
                
                const gutter = document.createElement("div");
                gutter.className = "block-grip";
                gutter.setAttribute("data-pos", String(pos));
                gutter.textContent = "⋮⋮";
                gutter.contentEditable = "false";
                
                const deco = Decoration.widget(pos, gutter, {
                  side: -1,
                  key: `grip-${pos}`,
                });
                decorations.push(deco);
              }
              return true;
            });

            return DecorationSet.create(doc, decorations);
          },
        },
      }),
    ];
  },
});
