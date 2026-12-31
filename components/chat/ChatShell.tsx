"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ChatHeader } from "./ChatHeader";
import { SessionSidebar } from "./SessionSidebar";
import { InspectorPanel } from "./InspectorPanel";

interface ChatShellProps {
  children: ReactNode;
  personaName?: string;
  personaSlug?: string;
  personaAvatarUrl?: string | null;
  sessionId?: string | null;
  relationship?: { closeness: number | null; mood: string; moodLabel?: string; relationshipLabel?: string; moodProfileLabel?: string; unknowable?: boolean } | null;
  onReset?: () => void;
  onSelectSession?: (id: string) => void;
  onNewSession?: () => void;
  onDeleteSession?: (id: string) => void;
  refreshKey?: number;
  presenceLabel?: string | null;
  presenceOnline?: boolean;
  typing?: boolean;
}

export function ChatShell({
  children,
  personaName,
  personaSlug,
  personaAvatarUrl,
  sessionId,
  relationship,
  onReset,
  onSelectSession,
  onNewSession,
  onDeleteSession,
  refreshKey,
  presenceLabel,
  presenceOnline,
  typing,
}: ChatShellProps) {
  const [leftDrawerOpen, setLeftDrawerOpen] = useState(false);
  const [rightDrawerOpen, setRightDrawerOpen] = useState(false);

  useEffect(() => {
    if (!leftDrawerOpen && !rightDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLeftDrawerOpen(false);
        setRightDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [leftDrawerOpen, rightDrawerOpen]);

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-transparent text-[var(--text-primary)]">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-md">
        <SessionSidebar
          sessionId={sessionId}
          refreshKey={refreshKey}
          onSelectSession={onSelectSession}
          onNewSession={onNewSession}
          onDeleteSession={onDeleteSession}
        />
      </aside>

      {/* Mobile Left Drawer */}
      {leftDrawerOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setLeftDrawerOpen(false)}
          />
          <aside className="relative z-50 flex w-72 max-w-[80vw] flex-col border-r border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[0_0_32px_var(--accent-glow)]">
            <SessionSidebar
              sessionId={sessionId}
              refreshKey={refreshKey}
              onSelectSession={(id) => {
                setLeftDrawerOpen(false);
                onSelectSession?.(id);
              }}
              onNewSession={() => {
                setLeftDrawerOpen(false);
                onNewSession?.();
              }}
              onDeleteSession={onDeleteSession}
              onClose={() => setLeftDrawerOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* Main Chat Area */}
      <main className="flex min-w-0 flex-1 flex-col bg-[var(--bg-shell)]/60">
        <ChatHeader
          personaName={personaName}
          personaSlug={personaSlug}
          personaAvatarUrl={personaAvatarUrl}
          relationship={relationship}
          presenceLabel={presenceLabel}
          presenceOnline={presenceOnline}
          typing={typing}
          onReset={onReset}
          onOpenSessions={() => setLeftDrawerOpen(true)}
          onOpenInspector={() => setRightDrawerOpen(true)}
        />
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </main>

      {/* Desktop Right Inspector */}
      <aside className="hidden xl:flex xl:w-80 xl:flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-md">
        <InspectorPanel
          personaSlug={personaSlug}
          sessionId={sessionId}
          relationship={relationship}
          refreshKey={refreshKey}
        />
      </aside>

      {/* Mobile/Tablet Right Drawer */}
      {rightDrawerOpen && (
        <div className="fixed inset-0 z-40 flex justify-end xl:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setRightDrawerOpen(false)}
          />
          <aside className="relative z-50 flex w-80 max-w-[85vw] flex-col border-l border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[0_0_32px_var(--accent-glow)]">
            <InspectorPanel
              personaSlug={personaSlug}
              sessionId={sessionId}
              relationship={relationship}
              refreshKey={refreshKey}
              onClose={() => setRightDrawerOpen(false)}
            />
          </aside>
        </div>
      )}
    </div>
  );
}
