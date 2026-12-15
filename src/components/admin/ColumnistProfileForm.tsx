"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ColumnistAvatar } from "@/components/ColumnistAvatar";
import { uploadMedia } from "@/lib/upload-client";

type Props = {
  userId: string;
  name: string;
  bio: string;
  roleLabel: string;
  avatarUrl: string | null;
  canEditRole?: boolean;
};

export function ColumnistProfileForm({
  userId,
  name,
  bio,
  roleLabel,
  avatarUrl,
  canEditRole = false,
}: Props) {
  const router = useRouter();
  const [form, setForm] = useState({ bio, roleLabel, avatarUrl });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const uploaded = await uploadMedia(file);
      setForm((current) => ({ ...current, avatarUrl: uploaded.url }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro no upload");
    } finally {
      setUploading(false);
    }
  }

  async function onSave() {
    setSaving(true);
    setError("");
    setMessage("");
    const res = await fetch(`/api/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bio: form.bio,
        avatarUrl: form.avatarUrl,
        ...(canEditRole ? { roleLabel: form.roleLabel } : {}),
      }),
    });
    const json = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(json.error || "Não foi possível salvar");
      return;
    }
    setMessage("Foto e bio salvas.");
    router.refresh();
  }

  return (
    <div className="desk-card" id="perfil">
      <p className="kicker">Foto e bio no site</p>
      <div className="desk-profile-grid">
        <div className="space-y-3">
          <ColumnistAvatar name={name} avatarUrl={form.avatarUrl} size="lg" />
          <label className="desk-filter cursor-pointer">
            {uploading ? "Enviando…" : "Enviar foto"}
            <input
              type="file"
              accept="image/*"
              disabled={uploading}
              className="sr-only"
              onChange={(event) => {
                void onPhoto(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
          {form.avatarUrl && (
            <button
              type="button"
              onClick={() => setForm((current) => ({ ...current, avatarUrl: null }))}
              className="desk-back"
            >
              Remover foto
            </button>
          )}
        </div>
        <div>
          {canEditRole && (
            <label className="block">
              <span className="kicker">Função</span>
              <input
                value={form.roleLabel}
                onChange={(event) => setForm({ ...form, roleLabel: event.target.value })}
                className="mt-2 w-full"
              />
            </label>
          )}
          <label className={canEditRole ? "mt-4 block" : "block"}>
            <span className="kicker">Bio</span>
            <textarea
              value={form.bio}
              onChange={(event) => setForm({ ...form, bio: event.target.value })}
              rows={5}
              className="mt-2 w-full"
            />
          </label>
          {error && <p className="desk-note is-bad">{error}</p>}
          {message && <p className="desk-note is-ok">{message}</p>}
          <button
            type="button"
            disabled={saving || uploading}
            onClick={() => void onSave()}
            className="btn-primary mt-4 text-xs uppercase tracking-[0.14em]"
          >
            {saving ? "Salvando…" : "Salvar perfil"}
          </button>
        </div>
      </div>
    </div>
  );
}
