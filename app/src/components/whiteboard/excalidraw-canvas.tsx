"use client";

import "@excalidraw/excalidraw/index.css";

import { CaptureUpdateAction, convertToExcalidrawElements, Excalidraw, exportToSvg, getSceneVersion, MainMenu } from "@excalidraw/excalidraw";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { AppState, BinaryFiles, ExcalidrawImperativeAPI, ExcalidrawInitialDataState } from "@excalidraw/excalidraw/types";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useAutosave, type SaveResult } from "@/components/work-log/save-status";
import { templateFor } from "@/lib/whiteboard-templates";

import type { SavedScene } from "./types";

/**
 * The drawing itself (Excalidraw, 2026-12-18). Loaded only on a board page, in the
 * browser (`next/dynamic`, no SSR). Fonts come from /excalidraw/fonts, copied out of the
 * package on install (scripts/copy-excalidraw-assets.mjs); anything missing falls back
 * to Excalidraw's CDN.
 */
declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH?: string | string[];
  }
}
if (typeof window !== "undefined") window.EXCALIDRAW_ASSET_PATH = `${window.location.origin}/excalidraw/`;

/**
 * The view settings worth keeping between visits; the rest is Excalidraw's own UI state.
 * Not scroll or zoom: a board opens fitted to the screen it is opened on (`fitView`).
 */
const KEPT_APP_STATE = ["viewBackgroundColor", "gridModeEnabled", "gridSize"] as const;

/**
 * Bring everything on the board into view, clear of Excalidraw's toolbars: zoom out
 * until it fills 80% of the canvas, but never zoom in past 100% (one sticky note
 * shouldn't fill the screen).
 */
function fitView(api: ExcalidrawImperativeAPI) {
  const elements = api.getSceneElements();
  if (!elements.length) return;
  const { width, height } = api.getAppState();
  const left = Math.min(...elements.map((e) => e.x));
  const top = Math.min(...elements.map((e) => e.y));
  const right = Math.max(...elements.map((e) => e.x + Math.abs(e.width)));
  const bottom = Math.max(...elements.map((e) => e.y + Math.abs(e.height)));
  const tooBig = right - left > width * 0.8 || bottom - top > height * 0.8;
  api.scrollToContent(undefined, tooBig ? { fitToViewport: true, viewportZoomFactor: 0.8, animate: false } : { fitToContent: true, animate: false });
}

/** Changes to the drawing, its pictures or the background; not panning or selecting. */
const versionOf = (elements: readonly ExcalidrawElement[], files: BinaryFiles, background: unknown) =>
  `${getSceneVersion(elements)}:${Object.keys(files).length}:${String(background)}`;

type Latest = { elements: readonly ExcalidrawElement[]; appState: AppState; files: BinaryFiles };

export default function ExcalidrawCanvas({
  boardId,
  name,
  template,
  initialScene,
  dark,
}: {
  boardId: string;
  name: string;
  template: string;
  initialScene: SavedScene | null;
  dark: boolean;
}) {
  const initialData = useMemo<ExcalidrawInitialDataState>(
    () =>
      initialScene
        ? {
            elements: initialScene.elements as unknown as ExcalidrawElement[],
            appState: initialScene.appState as Partial<AppState>,
            files: initialScene.files as unknown as BinaryFiles,
          }
        : { elements: [] },
    [initialScene],
  );

  // A new board draws its template once Excalidraw is up and its fonts have loaded:
  // labels measured in a fallback font come out clipped. The first save keeps it.
  // Either way the board then opens fitted to the screen.
  const apiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const opening = useRef(true);
  const drawTemplate = useCallback(
    async (api: ExcalidrawImperativeAPI) => {
      const shapes = templateFor(template).shapes;
      if (!shapes.length) return;
      const text = JSON.stringify(shapes);
      await Promise.all([document.fonts.load("20px Excalifont", text), document.fonts.load("20px Cascadia", text)]).catch(() => undefined);
      api.updateScene({
        // A copy: the converter rewrites the ids inside the objects it is given.
        elements: convertToExcalidrawElements(structuredClone(shapes) as unknown as ExcalidrawElementSkeleton[]),
        captureUpdate: CaptureUpdateAction.NEVER, // not something to undo
      });
      requestAnimationFrame(() => fitView(api));
    },
    [template],
  );

  // A saved board starts "saved"; a new one saves its template straight away.
  const [baseline] = useState(() =>
    initialScene
      ? versionOf(initialScene.elements as unknown as ExcalidrawElement[], initialScene.files as unknown as BinaryFiles, initialScene.appState.viewBackgroundColor)
      : "new",
  );
  const [version, setVersion] = useState(baseline);
  const latest = useRef<Latest | null>(null);
  const savedVersion = useRef(baseline);

  const save = useCallback(async (): Promise<SaveResult> => {
    const current = latest.current;
    if (!current) return { ok: true };
    const sentVersion = versionOf(current.elements, current.files, current.appState.viewBackgroundColor);
    const elements = current.elements.filter((element) => !element.isDeleted);
    // Only pictures still on the board travel with it.
    const used = new Set(elements.flatMap((element) => (element.type === "image" && element.fileId ? [element.fileId] : [])));
    const files = Object.fromEntries(Object.entries(current.files).filter(([id]) => used.has(id as never)));
    const appState = Object.fromEntries(KEPT_APP_STATE.map((key) => [key, current.appState[key]]));

    let preview: string | null = null;
    if (elements.length) {
      try {
        const svg = await exportToSvg({
          elements,
          appState: { exportBackground: true, viewBackgroundColor: current.appState.viewBackgroundColor, exportWithDarkMode: false },
          files: null,
          exportPadding: 24,
        });
        preview = svg.outerHTML.length <= 400_000 ? svg.outerHTML : null;
      } catch {
        preview = null; // the list shows the template name instead
      }
    }

    try {
      const response = await fetch(`/api/whiteboards/${boardId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scene: { elements, appState, files }, preview }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        return { ok: false, message: body?.error ?? "Couldn't save the board" };
      }
    } catch {
      return { ok: false, message: "Couldn't reach WorkNest to save the board" };
    }
    savedVersion.current = sentVersion;
    return { ok: true };
  }, [boardId]);

  useAutosave({ id: `whiteboard-${boardId}`, value: version, initial: baseline, save, delay: 1200 });

  // Leaving for another page mid-debounce: send what's left (the request outlives the page).
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);
  useEffect(
    () => () => {
      const current = latest.current;
      if (current && versionOf(current.elements, current.files, current.appState.viewBackgroundColor) !== savedVersion.current) void saveRef.current();
    },
    [],
  );

  const onChange = useCallback((elements: readonly ExcalidrawElement[], appState: AppState, files: BinaryFiles) => {
    latest.current = { elements, appState, files };
    const api = apiRef.current;
    if (opening.current && api) {
      opening.current = false;
      if (initialScene) requestAnimationFrame(() => fitView(api));
      else void drawTemplate(api);
    }
    setVersion(versionOf(elements, files, appState.viewBackgroundColor));
  }, [drawTemplate, initialScene]);

  return (
    <Excalidraw
      initialData={initialData}
      excalidrawAPI={(api) => (apiRef.current = api)}
      onChange={onChange}
      theme={dark ? "dark" : "light"}
      name={name}
      aiEnabled={false}
      UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, toggleTheme: false } }}
    >
      <MainMenu>
        <MainMenu.DefaultItems.SaveAsImage />
        <MainMenu.DefaultItems.Export />
        <MainMenu.DefaultItems.SearchMenu />
        <MainMenu.DefaultItems.Help />
        <MainMenu.DefaultItems.ClearCanvas />
        <MainMenu.Separator />
        <MainMenu.DefaultItems.ChangeCanvasBackground />
      </MainMenu>
    </Excalidraw>
  );
}
