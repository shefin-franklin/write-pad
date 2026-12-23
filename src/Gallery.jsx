import React, { useEffect, useRef, useState } from "react";
import {
  Plus,
  CloudUpload,
  CloudDownload,
  Trash2,
  Copy,
  Pencil,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  RefreshCw,
  Check,
} from "lucide-react";
import { render, W, H } from "./board";
import { api, remote, fresh } from "./storage";

function Preview({ board }) {
  const ref = useRef();
  useEffect(() => {
    const c = ref.current.getContext("2d");
    c.setTransform(320 / W, 0, 0, 180 / H, 0, 0);
    render(ref.current, board.strokes);
  }, [board]);
  return <canvas ref={ref} width={320} height={180} />;
}

export default function Gallery({
  boards,
  open,
  update,
  remove,
  notify,
  error,
}) {
  const [cloud, setCloud] = useState(false);
  const [availability, setAvailability] = useState("checking");
  const [page, setPage] = useState(0);
  const [result, setResult] = useState({ boards: [], more: false });
  const [edit, setEdit] = useState(null);
  const [pending, busy] = useState(false);
  const request = useRef();
  const current = boards[0];
  const items = cloud ? result.boards : boards.slice(page * 4, page * 4 + 4);
  const more = cloud ? result.more : boards.length > (page + 1) * 4;
  async function run(work) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    busy(true);
    const timer = setTimeout(() => controller.abort("timeout"), 60000);
    try {
      await work(controller.signal);
    } catch (e) {
      if (controller.signal.reason === "timeout")
        notify("Cloud request timed out. Try again.");
      else if (!controller.signal.aborted)
        notify(
          e instanceof TypeError
            ? "Cloud unavailable. Check your connection."
            : e.message,
        );
    } finally {
      clearTimeout(timer);
      if (request.current === controller) busy(false);
    }
  }
  function check() {
    setAvailability("checking");
    run(async (signal) => {
      try {
        const r = await fetch(api + "/health", { signal });
        if (!r.ok) {
          setAvailability(r.status === 404 ? "local" : "offline");
          return;
        }
        setAvailability((await r.json()).cloud ? "ready" : "local");
      } catch {
        setAvailability("offline");
      }
    });
  }
  useEffect(() => {
    check();
    return () => request.current?.abort();
  }, []);
  function changePage(n) {
    if (!cloud) return setPage(n);
    load(n);
  }
  function load(n) {
    run(async (signal) => {
      const data = await remote({ page: n, signal });
      setResult(data);
      setPage(n);
      setCloud(true);
    });
  }
  function duplicate(board) {
    const base = ("Copy of " + board.name).slice(0, 110);
    let name = base,
      i = 2;
    while (boards.some((b) => b.name === name)) name = base + " (" + i++ + ")";
    open({ ...board, id: fresh().id, name });
  }
  function erase() {
    const id = edit.board.id;
    if (!cloud) {
      remove(id);
      if (items.length === 1 && page > 0) setPage(page - 1);
      setEdit(null);
      return;
    }
    run(async (signal) => {
      await remote({ remove: id, signal });
      setEdit(null);
      setResult({ ...result, boards: items.filter((b) => b.id !== id) });
      load(page > 0 && items.length === 1 ? page - 1 : page);
    });
  }
  if (edit) {
    const renaming = edit.action === "rename";
    return (
      <>
        <h2>
          {renaming
            ? "Rename board"
            : cloud
              ? "Delete backup?"
              : "Delete board?"}
        </h2>
        {renaming ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = e.target.elements.title.value.trim();
              if (name) {
                update({ ...edit.board, name });
                setEdit(null);
              }
            }}
          >
            <input
              name="title"
              aria-label="Board name"
              required
              maxLength={120}
              autoFocus
              defaultValue={edit.board.name}
              pattern=".*\S.*"
            />
            <div className="shelf">
              <button type="button" onClick={() => setEdit(null)}>
                Cancel
              </button>
              <button className="pill black">Save name</button>
            </div>
          </form>
        ) : (
          <>
            <p className="boardName">
              Remove “{edit.board.name}” from{" "}
              {cloud ? "the cloud" : "this browser"}?{" "}
              {cloud ? "Local boards" : "Cloud backups"} will stay in place.
            </p>
            <div className="shelf">
              <button disabled={pending} onClick={() => setEdit(null)}>
                Cancel
              </button>
              <button
                disabled={pending}
                className="pill orange"
                onClick={erase}
              >
                Confirm deletion
              </button>
            </div>
          </>
        )}
      </>
    );
  }
  return (
    <>
      <h2>{cloud ? "Cloud backups" : "My boards"}</h2>
      <p className="libraryNote">
        {cloud
          ? "Open a backup as a new local copy."
          : error ||
            "Clearing site data removes local boards and access to backups."}
      </p>
      <div className="libraryActions">
        {cloud ? (
          <button
            onClick={() => {
              setCloud(false);
              setPage(0);
            }}
            disabled={pending}
          >
            <FolderOpen />
            Local
          </button>
        ) : (
          <>
            <button onClick={() => open(fresh(boards))}>
              <Plus />
              New board
            </button>
            {availability === "ready" ? (
              <>
                <button
                  disabled={pending}
                  title={"Back up " + current.name}
                  onClick={() =>
                    run(async (signal) => {
                      await remote({ board: current, signal });
                      notify("Saved to your private cloud library");
                    })
                  }
                >
                  <CloudUpload />
                  Back up
                </button>
                <button disabled={pending} onClick={() => load(0)}>
                  <CloudDownload />
                  Cloud
                </button>
              </>
            ) : availability === "local" ? (
              <span className="libraryNote">Device only</span>
            ) : (
              <button disabled={pending} onClick={check}>
                <RefreshCw />
                {pending ? "Checking…" : "Retry cloud"}
              </button>
            )}
          </>
        )}
      </div>
      <div className="tiles">
        {items.map((b) => (
          <div
            className={
              "boardCard " + (!cloud && current.id === b.id ? "current" : "")
            }
            key={b.id}
          >
            <button
              className="tile"
              onClick={() => (cloud ? duplicate(b) : open(b))}
              title={b.name}
            >
              <Preview board={b} />
              <span>{b.name}</span>
            </button>
            <div className="tileTools">
              {!cloud && current.id === b.id && (
                <Check size={16} aria-label="Current board" />
              )}
              {!cloud && (
                <>
                  <button
                    aria-label={"Rename " + b.name}
                    title="Rename"
                    onClick={() => setEdit({ board: b, action: "rename" })}
                  >
                    <Pencil />
                  </button>
                  <button
                    aria-label={"Duplicate " + b.name}
                    title="Duplicate"
                    onClick={() => duplicate(b)}
                  >
                    <Copy />
                  </button>
                </>
              )}
              <button
                aria-label={"Remove " + b.name}
                title="Remove"
                disabled={pending}
                onClick={() => setEdit({ board: b, action: "delete" })}
              >
                <Trash2 />
              </button>
            </div>
          </div>
        ))}
      </div>
      {!items.length && <p>No backups yet.</p>}
      {(page > 0 || more) && (
        <div className="pager">
          <button
            disabled={pending || !page}
            onClick={() => changePage(page - 1)}
          >
            <ChevronLeft />
            Previous
          </button>
          {page + 1}
          <button
            disabled={pending || !more}
            onClick={() => changePage(page + 1)}
          >
            Next
            <ChevronRight />
          </button>
        </div>
      )}
    </>
  );
}
