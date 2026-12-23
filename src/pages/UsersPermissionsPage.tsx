import React, { useEffect, useState } from 'react';
import { Check, Copy, Link2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { getRoleLabel, translations } from '../i18n/translations';
import type { AppUser, UserRole } from '../types/shop';
import { PageHeader } from '../components/ui/PageHeader';
import { Modal } from '../components/ui/Modal';
import { ConfirmDeleteModal } from '../components/ui/ConfirmDeleteModal';

const ROLE_MATRIX: {
  capabilityEn: string;
  capabilityAm: string;
  owner: boolean;
  manager: boolean;
  cashier: boolean;
  inventory_clerk: boolean;
}[] = [
  { capabilityEn: 'POS Checkout & Invoices', capabilityAm: 'የሽያጭ መስኮት (POS) እና ደረሰኞች', owner: true, manager: true, cashier: true, inventory_clerk: false },
  { capabilityEn: 'Register Products & IMEI Units', capabilityAm: 'ምርቶችን እና IMEI መመዝገብ', owner: true, manager: true, cashier: false, inventory_clerk: true },
  { capabilityEn: 'Approve Customer Credit Sales', capabilityAm: 'የደንበኛ የብድር ሽያጭ ማጽደቅ', owner: true, manager: true, cashier: false, inventory_clerk: false },
  { capabilityEn: 'View Cost Prices & Profit Margins', capabilityAm: 'የመግዣ ዋጋ እና የትርፍ መጠን ማየት', owner: true, manager: true, cashier: false, inventory_clerk: false },
  { capabilityEn: 'Manage Staff & Branch Settings', capabilityAm: 'ሰራተኞችን እና የቅርንጫፍ ቅንብሮችን ማስተዳደር', owner: true, manager: false, cashier: false, inventory_clerk: false },
];

async function copyTextSafely(text: string): Promise<boolean> {
  const cleanText = text.trim();
  if (!cleanText) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(cleanText);
      return true;
    } catch {
      // Fall through to legacy textarea copy for mobile WebViews and embedded frames
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = cleanText;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
}

export const UsersPermissionsPage: React.FC = () => {
  const {
    language,
    persistenceMode,
    activeBranchId,
    users,
    branches,
    toggleUserActive,
    addUser,
    updateUser,
    deleteUser,
    ensureStaffInvite,
    getStaffInviteUrl,
  } = useShopStore();
  const t = translations[language];
  const isAm = language === 'am';
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [deletingUser, setDeletingUser] = useState<AppUser | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [copiedUserId, setCopiedUserId] = useState<string | null>(null);
  const [inviteLoadingId, setInviteLoadingId] = useState<string | null>(null);
  const [inviteShareTarget, setInviteShareTarget] = useState<{
    user: AppUser;
    url: string;
  } | null>(null);
  const [copiedInModal, setCopiedInModal] = useState(false);

  const defaultBranchId =
    activeBranchId !== 'all' ? activeBranchId : branches[0]?.id ?? '';

  const [form, setForm] = useState({
    name: '',
    email: '',
    role: 'cashier' as UserRole,
    branchId: defaultBranchId,
  });

  useEffect(() => {
    setForm((prev) =>
      branches.some((b) => b.id === prev.branchId)
        ? prev
        : { ...prev, branchId: defaultBranchId }
    );
  }, [branches, defaultBranchId]);

  const openCreateModal = () => {
    setEditingUser(null);
    setForm({ name: '', email: '', role: 'cashier', branchId: defaultBranchId });
    setModalOpen(true);
  };

  const openEditModal = (user: AppUser) => {
    setEditingUser(user);
    setForm({
      name: user.name,
      email: user.email,
      role: user.role,
      branchId: user.branchId,
    });
    setModalOpen(true);
  };

  const handleCopyInvite = async (staff: AppUser) => {
    setInviteLoadingId(staff.id);
    try {
      const code = await ensureStaffInvite(staff.id);
      if (!code) return;
      const url = getStaffInviteUrl(code);
      const copied = await copyTextSafely(url);
      if (copied) {
        setCopiedUserId(staff.id);
        window.setTimeout(() => {
          setCopiedUserId((prev) => (prev === staff.id ? null : prev));
        }, 2500);
      } else {
        setCopiedInModal(false);
        setInviteShareTarget({ user: { ...staff, inviteCode: code }, url });
      }
    } finally {
      setInviteLoadingId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim()) return;
    setIsSaving(true);
    try {
      if (editingUser) {
        await updateUser(editingUser.id, {
          name: form.name.trim(),
          email: form.email.trim(),
          role: form.role,
          branchId: form.branchId || defaultBranchId || 'branch-main',
          active: editingUser.active,
        });
        setEditingUser(null);
        setForm({ name: '', email: '', role: 'cashier', branchId: defaultBranchId });
        setModalOpen(false);
      } else {
        const created = await addUser({
          name: form.name.trim(),
          email: form.email.trim(),
          role: form.role,
          branchId: form.branchId || defaultBranchId || 'branch-main',
          active: true,
        });
        const code = created.inviteCode || (await ensureStaffInvite(created.id));
        setEditingUser(null);
        setForm({ name: '', email: '', role: 'cashier', branchId: defaultBranchId });
        setModalOpen(false);
        if (code) {
          const url = getStaffInviteUrl(code);
          const copied = await copyTextSafely(url);
          setCopiedInModal(copied);
          setInviteShareTarget({ user: { ...created, inviteCode: code }, url });
        }
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopyInModal = async () => {
    if (!inviteShareTarget) return;
    const copied = await copyTextSafely(inviteShareTarget.url);
    if (copied) {
      setCopiedInModal(true);
      window.setTimeout(() => setCopiedInModal(false), 2500);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingUser) return;
    setIsDeleting(true);
    try {
      await deleteUser(deletingUser.id);
      setDeletingUser(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`${users.length} ${isAm ? 'የሰራተኛ መገለጫዎች' : 'staff profiles'}${persistenceMode === 'demo' ? ` · ${t.demoRecordBadge}` : ''}`}
        title={t.pages.users}
        subtitle={
          isAm
            ? 'በሚና የተከፋፈሉ የሰራተኛ መለያዎች፣ ቀጥታ የመጋበዣ ሊንኮች እና የቅርንጫፍ ፍቃድ ቁጥጥር።'
            : 'Role-based staff accounts, direct registration links, and branch access controls.'
        }
        action={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap sm:min-h-[40px] sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            {isAm ? 'ሰራተኛ ጨምር' : 'Add Staff Member'}
          </button>
        }
      />

      {users.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
          {isAm ? 'ገና የተመዘገበ ሰራተኛ የለም።' : 'No staff members added yet.'}
        </div>
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {users.map((u) => {
              const branch = branches.find((b) => b.id === u.branchId)?.name ?? '-';
              const isCopied = copiedUserId === u.id;
              const isLoadingInvite = inviteLoadingId === u.id;
              return (
                <div key={u.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{u.name}</p>
                      <p className="truncate text-xs text-slate-500">{u.email}</p>
                      <p className="mt-1 text-xs text-slate-700">
                        {getRoleLabel(u.role, language)} · {branch}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-medium ${
                        u.active
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {u.active ? (isAm ? 'ንቁ' : 'Active') : (isAm ? 'ታግዷል' : 'Suspended')}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
                    <button
                      type="button"
                      disabled={isLoadingInvite}
                      onClick={() => void handleCopyInvite(u)}
                      className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                        isCopied
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                          : 'border-blue-200 bg-blue-50/70 text-blue-700 hover:bg-blue-100/70'
                      }`}
                    >
                      {isCopied ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
                      <span>{isCopied ? t.invite.copied : t.invite.copyLink}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleUserActive(u.id)}
                      className="min-h-[40px] rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {u.active ? (isAm ? 'አግድ' : 'Suspend') : (isAm ? 'አንቃ' : 'Activate')}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(u)}
                      aria-label={`${t.common.edit} ${u.name}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingUser(u)}
                      aria-label={`${t.common.delete} ${u.name}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">{isAm ? 'ሰራተኛ' : 'Staff Member'}</th>
                    <th className="px-4 py-3">{isAm ? 'ሚና' : 'Role'}</th>
                    <th className="px-4 py-3">{t.common.branch}</th>
                    <th className="px-4 py-3">{t.common.status}</th>
                    <th className="px-5 py-3 text-right">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => {
                    const branch = branches.find((b) => b.id === u.branchId)?.name ?? '-';
                    const isCopied = copiedUserId === u.id;
                    const isLoadingInvite = inviteLoadingId === u.id;
                    return (
                      <tr key={u.id}>
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-slate-900">{u.name}</p>
                          <p className="text-xs text-slate-500">{u.email}</p>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-medium text-slate-700">
                          {getRoleLabel(u.role, language)}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">{branch}</td>
                        <td className="px-4 py-3.5 text-xs font-medium">
                          <span className={u.active ? 'text-emerald-700' : 'text-slate-400'}>
                            {u.active ? (isAm ? 'ንቁ' : 'Active') : (isAm ? 'ታግዷል' : 'Suspended')}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={isLoadingInvite}
                              onClick={() => void handleCopyInvite(u)}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                                isCopied
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                                  : 'border-blue-200 bg-blue-50/70 text-blue-700 hover:bg-blue-100/70'
                              }`}
                            >
                              {isCopied ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <Link2 className="h-3.5 w-3.5" />
                              )}
                              <span>{isCopied ? t.invite.copied : t.invite.copyLink}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void toggleUserActive(u.id)}
                              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              {u.active ? (isAm ? 'አግድ' : 'Suspend') : (isAm ? 'አንቃ' : 'Activate')}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              aria-label={`${t.common.edit} ${u.name}`}
                              title={t.common.edit}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingUser(u)}
                              aria-label={`${t.common.delete} ${u.name}`}
                              title={t.common.delete}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Role Permission Matrix */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            {isAm ? 'የፍቃድ ሰንጠረዥ' : 'Permission Matrix'}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-3 py-3 sm:px-5">{isAm ? 'ፍቃድ / ተግባር' : 'Capability'}</th>
                <th className="px-2.5 py-3 text-center sm:px-4">{getRoleLabel('owner', language)}</th>
                <th className="px-2.5 py-3 text-center sm:px-4">{getRoleLabel('manager', language)}</th>
                <th className="px-2.5 py-3 text-center sm:px-4">{getRoleLabel('cashier', language)}</th>
                <th className="px-2.5 py-3 text-center sm:px-4">{getRoleLabel('inventory_clerk', language)}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ROLE_MATRIX.map((row) => (
                <tr key={row.capabilityEn}>
                  <td className="px-3 py-3 text-xs font-medium text-slate-800 sm:px-5">
                    {isAm ? row.capabilityAm : row.capabilityEn}
                  </td>
                  {(['owner', 'manager', 'cashier', 'inventory_clerk'] as const).map((role) => (
                    <td key={role} className="px-2.5 py-3 text-center sm:px-4">
                      {row[role] ? (
                        <Check className="mx-auto h-4 w-4 text-emerald-700" />
                      ) : (
                        <X className="mx-auto h-4 w-4 text-slate-300" />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Staff Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingUser(null);
        }}
        title={
          editingUser
            ? (isAm ? 'ሰራተኛ አስተካክል' : `${t.common.edit} Staff Member`)
            : (isAm ? 'ሰራተኛ ጨምር' : 'Add Staff Member')
        }
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'ሙሉ ስም' : 'Full Name'}</label>
            <input
              required
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'Google ኢሜይል' : 'Google Email'}</label>
            <input
              required
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="staff@gmail.com"
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'ሚና' : 'Role'}</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              >
                <option value="owner">{getRoleLabel('owner', language)}</option>
                <option value="manager">{getRoleLabel('manager', language)}</option>
                <option value="cashier">{getRoleLabel('cashier', language)}</option>
                <option value="inventory_clerk">{getRoleLabel('inventory_clerk', language)}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t.common.branch}</label>
              <select
                value={form.branchId}
                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setEditingUser(null);
              }}
              className="min-h-[40px] rounded-lg border border-slate-300 px-4 text-xs font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[40px] rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {t.common.save}
            </button>
          </div>
        </form>
      </Modal>

      {/* Share Invite Link Modal */}
      <Modal
        open={Boolean(inviteShareTarget)}
        onClose={() => setInviteShareTarget(null)}
        title={t.invite.modalTitle}
      >
        {inviteShareTarget && (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-slate-600">{t.invite.modalDesc}</p>

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
              <p className="font-medium text-slate-500">{t.invite.expectedEmailLabel}</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {inviteShareTarget.user.name} · {inviteShareTarget.user.email}
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                {t.invite.linkLabel}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  readOnly
                  value={inviteShareTarget.url}
                  onFocus={(e) => e.currentTarget.select()}
                  className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 font-mono text-xs text-slate-800"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyInModal()}
                  className={`inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-medium transition-colors ${
                    copiedInModal
                      ? 'bg-emerald-600 text-white'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  {copiedInModal ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedInModal ? t.invite.copied : t.invite.copyLink}</span>
                </button>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setInviteShareTarget(null)}
                className="min-h-[40px] rounded-lg border border-slate-300 px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {t.invite.close}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(deletingUser)}
        language={language}
        itemName={deletingUser ? `${deletingUser.name} (${deletingUser.email})` : undefined}
        loading={isDeleting}
        onCancel={() => setDeletingUser(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};
