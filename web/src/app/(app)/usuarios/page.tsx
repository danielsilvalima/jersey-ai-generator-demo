"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KeyRound, Loader2, Pencil, UserPlus } from "lucide-react";
import { useFeedback } from "@/components/feedback/feedback-provider";
import { fetchAccountProfile, roleLabel, type AccountUser, type UserRole } from "@/lib/account";
import { clearAuthToken, getAuthToken } from "@/lib/auth";
import { changeUserPassword, createUser, fetchUsers, updateUser } from "@/lib/users";

type UserModalState = {
  user: AccountUser;
} | null;

export default function UsuariosPage() {
  const router = useRouter();
  const feedback = useFeedback();
  const [profile, setProfile] = useState<AccountUser | null>(null);
  const [users, setUsers] = useState<AccountUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [passwordModal, setPasswordModal] = useState<UserModalState>(null);
  const [editModal, setEditModal] = useState<UserModalState>(null);
  const [showCreate, setShowCreate] = useState(false);
  const firstLoadDoneRef = useRef(false);

  const isAdmin = profile?.role === "administrador";

  const load = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      router.replace("/login");
      return;
    }
    setLoading(true);
    const profileRes = await fetchAccountProfile(token);
    if (!profileRes.ok) {
      if (profileRes.unauthorized) {
        clearAuthToken();
        router.replace("/login");
        return;
      }
      feedback.error(profileRes.message);
      setLoading(false);
      return;
    }
    setProfile(profileRes.user);

    const usersRes = await fetchUsers(token);
    if (!usersRes.ok) {
      if (usersRes.unauthorized) {
        clearAuthToken();
        router.replace("/login");
        return;
      }
      feedback.error(usersRes.message);
      setUsers([]);
      setLoading(false);
      return;
    }
    setUsers(usersRes.users);
    setLoading(false);
  }, [feedback, router]);

  useEffect(() => {
    if (firstLoadDoneRef.current) return;
    firstLoadDoneRef.current = true;
    void load();
  }, [load]);

  const pageTitle = useMemo(() => (isAdmin ? "Usuários" : "Minha conta"), [isAdmin]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">{pageTitle}</h1>
          <p className="mt-2 max-w-2xl text-sm text-zinc-400 md:text-base">
            {isAdmin
              ? "Admin pode cadastrar, editar e trocar senha de todos. Cada usuário também edita o próprio cadastro."
              : "Edite seus dados de cadastro e altere sua senha de acesso."}
          </p>
        </div>
        {isAdmin ? (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="btn-primary inline-flex shrink-0 items-center justify-center gap-2 self-start"
          >
            <UserPlus className="h-4 w-4" />
            Novo usuário
          </button>
        ) : null}
      </div>

      {loading ? (
        <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-surface-950/50 px-6 py-10 text-sm text-zinc-400">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
          Carregando usuários…
        </div>
      ) : users.length === 0 ? (
        <div className="card-surface rounded-2xl p-6 text-sm text-zinc-400">
          Nenhum usuário encontrado.
        </div>
      ) : (
        <ul className="space-y-3">
          {users.map((user) => {
            const canManage = isAdmin || profile?.id === user.id;
            return (
              <li
                key={user.id}
                className="card-surface flex flex-col gap-4 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-600/15 text-sm font-bold text-accent-300">
                    {user.initials ?? user.email.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">
                      {user.fullName?.trim() || user.email}
                    </p>
                    <p className="truncate text-sm text-zinc-400">{user.email}</p>
                    <span className="mt-2 inline-flex rounded-full bg-white/5 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-300">
                      {roleLabel(user.role)}
                    </span>
                  </div>
                </div>
                {canManage ? (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setEditModal({ user })}
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:border-accent-500/40 hover:text-white"
                    >
                      <Pencil className="h-4 w-4" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => setPasswordModal({ user })}
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:border-accent-500/40 hover:text-white"
                    >
                      <KeyRound className="h-4 w-4" />
                      Alterar senha
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {showCreate && profile && isAdmin ? (
        <CreateUserModal
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false);
            void load();
          }}
        />
      ) : null}

      {editModal && profile ? (
        <EditUserModal
          user={editModal.user}
          canEditRole={isAdmin}
          onClose={() => setEditModal(null)}
          onSaved={() => {
            setEditModal(null);
            feedback.success("Usuário atualizado.");
            void load();
          }}
        />
      ) : null}

      {passwordModal ? (
        <ChangePasswordModal
          user={passwordModal.user}
          onClose={() => setPasswordModal(null)}
          onSaved={() => {
            setPasswordModal(null);
            feedback.success("Senha atualizada com sucesso.");
          }}
        />
      ) : null}
    </div>
  );
}

function CreateUserModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const feedback = useFeedback();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [role, setRole] = useState<UserRole>("administrativo");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const token = getAuthToken();
    if (!token) return;
    setLoading(true);
    const res = await createUser(token, {
      fullName,
      email,
      password,
      passwordConfirmation,
      role,
    });
    setLoading(false);
    if (!res.ok) {
      feedback.error(res.message);
      return;
    }
    feedback.success("Usuário cadastrado.");
    onCreated();
  }

  return (
    <ModalShell title="Novo usuário" onClose={onClose}>
      <form className="space-y-4" onSubmit={onSubmit}>
        <label className="block space-y-2">
          <span className="text-sm font-medium text-zinc-300">Nome</span>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="input-dark"
          />
        </label>
        <label className="block space-y-2">
          <span className="text-sm font-medium text-zinc-300">E-mail</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input-dark"
          />
        </label>
        <label className="block space-y-2">
          <span className="text-sm font-medium text-zinc-300">Perfil</span>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="input-dark"
          >
            <option value="administrativo">Administrativo</option>
            <option value="administrador">Administrador</option>
          </select>
        </label>
        <label className="block space-y-2">
          <span className="text-sm font-medium text-zinc-300">Senha</span>
          <input
            type="password"
            required
            minLength={8}
            maxLength={32}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="input-dark"
          />
        </label>
        <label className="block space-y-2">
          <span className="text-sm font-medium text-zinc-300">Confirmar senha</span>
          <input
            type="password"
            required
            minLength={8}
            maxLength={32}
            value={passwordConfirmation}
            onChange={(e) => setPasswordConfirmation(e.target.value)}
            className="input-dark"
          />
        </label>
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="btn-ghost px-5 py-2.5">
            Cancelar
          </button>
          <button type="submit" disabled={loading} className="btn-primary px-5 py-2.5">
            {loading ? "Salvando…" : "Cadastrar"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function EditUserModal({
  user,
  canEditRole,
  onClose,
  onSaved,
}: {
  user: AccountUser;
  canEditRole: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const feedback = useFeedback();
  const [fullName, setFullName] = useState(user.fullName ?? "");
  const [email, setEmail] = useState(user.email);
  const [role, setRole] = useState<UserRole>(user.role);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const token = getAuthToken();
    if (!token) return;
    setLoading(true);
    const res = await updateUser(token, user.id, {
      fullName,
      email,
      ...(canEditRole ? { role } : {}),
    });
    setLoading(false);
    if (!res.ok) {
      feedback.error(res.message);
      return;
    }
    onSaved();
  }

  return (
    <ModalShell title={`Editar — ${user.fullName ?? user.email}`} onClose={onClose}>
      <form className="space-y-4" onSubmit={onSubmit}>
        <label className="block space-y-2">
          <span className="text-sm font-medium text-zinc-300">Nome</span>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="input-dark"
          />
        </label>
        <label className="block space-y-2">
          <span className="text-sm font-medium text-zinc-300">E-mail</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input-dark"
          />
        </label>
        {canEditRole ? (
          <label className="block space-y-2">
            <span className="text-sm font-medium text-zinc-300">Perfil</span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="input-dark"
            >
              <option value="administrativo">Administrativo</option>
              <option value="administrador">Administrador</option>
            </select>
          </label>
        ) : (
          <p className="text-sm text-zinc-500">
            Perfil: <span className="text-zinc-300">{roleLabel(user.role)}</span>
          </p>
        )}
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="btn-ghost px-5 py-2.5">
            Cancelar
          </button>
          <button type="submit" disabled={loading} className="btn-primary px-5 py-2.5">
            {loading ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function ChangePasswordModal({
  user,
  onClose,
  onSaved,
}: {
  user: AccountUser;
  onClose: () => void;
  onSaved: () => void;
}) {
  const feedback = useFeedback();
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const token = getAuthToken();
    if (!token) return;
    setLoading(true);
    const res = await changeUserPassword(token, user.id, {
      password,
      passwordConfirmation,
    });
    setLoading(false);
    if (!res.ok) {
      feedback.error(res.message);
      return;
    }
    onSaved();
  }

  return (
    <ModalShell title={`Alterar senha — ${user.fullName ?? user.email}`} onClose={onClose}>
      <form className="space-y-4" onSubmit={onSubmit}>
        <label className="block space-y-2">
          <span className="text-sm font-medium text-zinc-300">Nova senha</span>
          <input
            type="password"
            required
            minLength={8}
            maxLength={32}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="input-dark"
          />
        </label>
        <label className="block space-y-2">
          <span className="text-sm font-medium text-zinc-300">Confirmar nova senha</span>
          <input
            type="password"
            required
            minLength={8}
            maxLength={32}
            value={passwordConfirmation}
            onChange={(e) => setPasswordConfirmation(e.target.value)}
            className="input-dark"
          />
        </label>
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="btn-ghost px-5 py-2.5">
            Cancelar
          </button>
          <button type="submit" disabled={loading} className="btn-primary px-5 py-2.5">
            {loading ? "Salvando…" : "Salvar senha"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center">
      <button type="button" className="absolute inset-0" aria-label="Fechar" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-white/10 bg-surface-900 p-6 shadow-2xl">
        <div className="mb-5 flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold text-white">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-sm text-zinc-400 hover:bg-white/5 hover:text-white"
          >
            Fechar
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
