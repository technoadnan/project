/* Excalidraw behind a small API, so the site itself needs no React and no build. */
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Excalidraw, MainMenu, exportToSvg, restore } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";

const keep = s => ({ viewBackgroundColor: s.viewBackgroundColor, scrollX: s.scrollX, scrollY: s.scrollY, zoom: s.zoom, gridModeEnabled: s.gridModeEnabled });

function Board({ data, theme, view, onChange, onApi }) {
  const [look, setLook] = React.useState(theme);
  const start = React.useMemo(() => data ? { ...restore(data, null, null), scrollToContent: true } : { appState: { currentItemRoughness: 0, currentItemFontFamily: 6 } }, []);
  return (
    <Excalidraw
      excalidrawAPI={api => onApi(api, setLook)} initialData={start} theme={look} viewModeEnabled={view} aiEnabled={false}
      UIOptions={{ canvasActions: { toggleTheme: false, loadScene: false } }}
      onChange={(elements, state, files) => onChange?.({ elements: elements.filter(e => !e.isDeleted), appState: keep(state), files })}
    >
      <MainMenu><MainMenu.DefaultItems.SaveToActiveFile /><MainMenu.DefaultItems.Export /><MainMenu.DefaultItems.SaveAsImage /><MainMenu.DefaultItems.Help /><MainMenu.DefaultItems.ClearCanvas /><MainMenu.DefaultItems.ChangeCanvasBackground /></MainMenu>
    </Excalidraw>
  );
}

/** Loads the fonts at once. A text that is measured before its font is there gets a box that is too small and loses its last letter. */
async function fonts() {
  for (let i = 0; i < 60 && ![...document.fonts].some(f => f.family.includes("Nunito")); i++) await new Promise(r => setTimeout(r, 50));
  await Promise.all(["Nunito", "Excalifont", "Comic Shanns"].map(f => document.fonts.load(`20px "${f}"`, "Abc").catch(() => {})));
}

/** Puts a whiteboard into an element. The answer has setTheme, refresh and off. */
export function mount(el, options) {
  const root = createRoot(el); let api = null, look = null;
  root.render(<Board {...options} onApi={(a, l) => { api = a; look = l; fonts(); }} />);
  return { setTheme: t => look?.(t), refresh: () => api?.refresh(), off: () => flushSync(() => root.unmount()) };
}

/** The drawing as one SVG text, with its fonts inside. */
export async function toSVG(data) {
  const svg = await exportToSvg({ elements: data.elements, appState: { exportBackground: false, viewBackgroundColor: "#ffffff" }, files: data.files || {}, exportPadding: 16 });
  return svg.outerHTML;
}
