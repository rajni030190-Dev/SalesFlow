import React, { useState, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Pencil, Users, Mail, Copy, Check, Trash2 } from 'lucide-react';
import { useUsers, useTeams, useInvitations, useUserMutations } from '../../hooks/useUsers';
import {
  createUserFormSchema,
  CreateUserFormData,
  updateUserFormSchema,
  UpdateUserFormData,
  createTeamFormSchema,
  CreateTeamFormData,
} from '../../schemas/user.schema';
import { applyServerValidationErrors, getErrorMessage } from '../../lib/errors';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Textarea } from '../../components/ui/Textarea';
import { DataTable, Column } from '../../components/ui/DataTable';
import { SearchFilterBar } from '../../components/ui/SearchFilterBar';
import { ErrorState } from '../../components/ui/ErrorState';

export const TeamsPage: React.FC = () => {
  const { user: currentUser, hasRole } = useAuth();
  const isAdmin = hasRole(['SUPER_ADMIN', 'COMPANY_ADMIN']);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [isEmailInviteOpen, setIsEmailInviteOpen] = useState(false);
  const [isTeamOpen, setIsTeamOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [inviteFirstName, setInviteFirstName] = useState('');
  const [inviteLastName, setInviteLastName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('SALES_EXECUTIVE');
  const [inviteTeamId, setInviteTeamId] = useState('');
  const [generatedInviteLink, setGeneratedInviteLink] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const { data: users = [], isLoading, isError, error, refetch } = useUsers({
    role: roleFilter || undefined,
  });
  const { data: teams = [], isError: isTeamsError, refetch: refetchTeams } = useTeams();
  const { data: invitations = [] } = useInvitations(isAdmin);
  const { createUser, updateUser, createTeam, sendInvitation, revokeInvitation } = useUserMutations();

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u: any) =>
      `${u.firstName} ${u.lastName} ${u.email} ${u.team?.name || ''}`.toLowerCase().includes(q)
    );
  }, [users, search]);

  const {
    register: registerCreate,
    handleSubmit: handleCreateSubmit,
    reset: resetCreate,
    setError: setCreateError,
    formState: { errors: createErrors, isSubmitting: isCreating },
  } = useForm<CreateUserFormData>({
    resolver: zodResolver(createUserFormSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      password: 'SalesFlow2026!',
      phone: '',
      role: 'SALES_EXECUTIVE',
      teamId: '',
    },
  });

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEdit,
    setError: setEditError,
    formState: { errors: editErrors, isSubmitting: isUpdating },
  } = useForm<UpdateUserFormData>({
    resolver: zodResolver(updateUserFormSchema),
  });

  const {
    register: registerTeam,
    handleSubmit: handleTeamSubmit,
    reset: resetTeam,
    setError: setTeamError,
    formState: { errors: teamErrors, isSubmitting: isCreatingTeam },
  } = useForm<CreateTeamFormData>({
    resolver: zodResolver(createTeamFormSchema),
    defaultValues: {
      name: '',
      description: '',
      managerId: '',
    },
  });

  const onCreateUser = async (formData: CreateUserFormData) => {
    try {
      await createUser.mutateAsync({
        firstName: formData.firstName,
        lastName: formData.lastName,
        email: formData.email,
        password: formData.password,
        phone: formData.phone || undefined,
        role: formData.role,
        teamId: formData.teamId || undefined,
      });
      setIsInviteOpen(false);
      resetCreate();
    } catch (err) {
      applyServerValidationErrors(err, setCreateError);
    }
  };

  const openEditUser = (u: any) => {
    setEditingUser(u);
    resetEdit({
      firstName: u.firstName || '',
      lastName: u.lastName || '',
      phone: u.phone || '',
      role: u.role,
      teamId: u.teamId || '',
      isActive: u.isActive ?? true,
    });
  };

  const onUpdateUser = async (formData: UpdateUserFormData) => {
    if (!editingUser) return;
    try {
      await updateUser.mutateAsync({
        id: editingUser.id,
        data: {
          firstName: formData.firstName,
          lastName: formData.lastName,
          phone: formData.phone || null,
          role: isAdmin && editingUser.id !== currentUser?.id ? formData.role : undefined,
          teamId: formData.teamId || null,
          isActive: editingUser.id !== currentUser?.id ? formData.isActive : undefined,
        },
      });
      setEditingUser(null);
    } catch (err) {
      applyServerValidationErrors(err, setEditError);
    }
  };

  const onCreateTeam = async (formData: CreateTeamFormData) => {
    try {
      await createTeam.mutateAsync({
        name: formData.name,
        description: formData.description || undefined,
        managerId: formData.managerId || undefined,
      });
      setIsTeamOpen(false);
      resetTeam();
    } catch (err) {
      applyServerValidationErrors(err, setTeamError);
    }
  };

  const roleBadge = (role: string) => {
    switch (role) {
      case 'SUPER_ADMIN':
        return <Badge variant="danger" size="sm">Super Admin</Badge>;
      case 'COMPANY_ADMIN':
        return <Badge variant="primary" size="sm">Company Admin</Badge>;
      case 'SALES_MANAGER':
        return <Badge variant="warning" size="sm">Sales Manager</Badge>;
      default:
        return <Badge variant="info" size="sm">Sales Executive</Badge>;
    }
  };

  const columns: Column<any>[] = [
    {
      header: 'Employee',
      cell: (row) => (
        <span className="font-bold text-slate-900">
          {row.firstName} {row.lastName}
        </span>
      ),
    },
    {
      header: 'Contact',
      cell: (row) => (
        <div className="text-slate-500">
          <div>{row.email}</div>
          <div className="text-[10px] text-slate-400">{row.phone || 'No phone'}</div>
        </div>
      ),
    },
    {
      header: 'Role',
      cell: (row) => roleBadge(row.role),
    },
    {
      header: 'Team',
      cell: (row) => (
        <span className="text-slate-600 font-medium">{row.team?.name || 'Unassigned'}</span>
      ),
    },
    {
      header: 'Assigned Leads',
      cell: (row) => (
        <span className="text-slate-700 font-semibold">{row._count?.assignedLeads || 0}</span>
      ),
    },
    {
      header: 'Active Deals',
      cell: (row) => (
        <span className="text-slate-700 font-semibold">{row._count?.ownedDeals || 0}</span>
      ),
    },
    {
      header: 'Status',
      cell: (row) => (
        <Badge variant={row.isActive !== false ? 'success' : 'neutral'} size="sm">
          {row.isActive !== false ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      header: 'Actions',
      headerClassName: 'text-right',
      className: 'text-right',
      cell: (row) =>
        isAdmin ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openEditUser(row)}
            className="h-7 text-xs"
            aria-label={`Edit ${row.firstName} ${row.lastName}`}
          >
            <Pencil className="w-3 h-3 mr-1" aria-hidden="true" />
            Edit
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Sales Teams & Reps</h2>
          <p className="text-xs text-slate-500 mt-1">
            Manage organization members, team assignments, and operational permissions
          </p>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                resetTeam();
                setIsTeamOpen(true);
              }}
              leftIcon={<Users className="w-3.5 h-3.5" />}
            >
              New Team
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setGeneratedInviteLink(null);
                setInviteFirstName('');
                setInviteLastName('');
                setInviteEmail('');
                setInviteRole('SALES_EXECUTIVE');
                setInviteTeamId('');
                setIsEmailInviteOpen(true);
              }}
              leftIcon={<Mail className="w-3.5 h-3.5" />}
            >
              Invite by Email
            </Button>
            <Button
              size="sm"
              onClick={() => {
                resetCreate();
                setIsInviteOpen(true);
              }}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Add Employee
            </Button>
          </div>
        )}
      </div>

      {/* Teams Overview Cards */}
      {isTeamsError ? (
        <ErrorState
          compact
          message="Could not load team breakdown."
          onRetry={() => refetchTeams()}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {teams.map((team: any) => (
            <div
              key={team.id}
              className="p-4 rounded-xl bg-white border border-slate-200/80 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">{team.name}</h3>
                <Badge variant="primary" size="sm">
                  {team._count?.members || 0} Members
                </Badge>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {team.description || 'No description provided.'}
              </p>
              <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                <span>
                  Manager:{' '}
                  <strong>
                    {team.manager
                      ? `${team.manager.firstName} ${team.manager.lastName}`
                      : 'Unassigned'}
                  </strong>
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <SearchFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search employees by name, email, or team..."
        filters={[
          {
            id: 'role',
            label: 'Role',
            value: roleFilter,
            options: [
              { label: 'Company Admin', value: 'COMPANY_ADMIN' },
              { label: 'Sales Manager', value: 'SALES_MANAGER' },
              { label: 'Sales Executive', value: 'SALES_EXECUTIVE' },
            ],
            onChange: setRoleFilter,
          },
        ]}
        hasActiveFilters={Boolean(search || roleFilter)}
        onResetFilters={() => {
          setSearch('');
          setRoleFilter('');
        }}
      />

      <DataTable
        columns={columns}
        data={filteredUsers}
        isLoading={isLoading}
        isError={isError}
        errorMessage={getErrorMessage(error, 'Failed to load team members.')}
        onRetry={() => refetch()}
        keyExtractor={(row) => row.id}
        ariaLabel="Team members table"
        emptyTitle="No employees found"
        emptyDescription="No organization members match your current filter."
      />

      {/* Add Employee Modal */}
      <Modal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        title="Add Organization Member"
      >
        <form onSubmit={handleCreateSubmit(onCreateUser)} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="First Name"
              required
              {...registerCreate('firstName')}
              error={createErrors.firstName?.message}
            />
            <Input
              label="Last Name"
              required
              {...registerCreate('lastName')}
              error={createErrors.lastName?.message}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Work Email"
              type="email"
              required
              {...registerCreate('email')}
              error={createErrors.email?.message}
            />
            <Input
              label="Initial Password"
              type="password"
              required
              helperText="Minimum 8 characters"
              {...registerCreate('password')}
              error={createErrors.password?.message}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="Direct Phone" {...registerCreate('phone')} />
            <Select
              label="Assigned Role"
              options={[
                { label: 'Sales Executive', value: 'SALES_EXECUTIVE' },
                { label: 'Sales Manager', value: 'SALES_MANAGER' },
                { label: 'Company Admin', value: 'COMPANY_ADMIN' },
              ]}
              {...registerCreate('role')}
            />
            <Select
              label="Assigned Team"
              placeholder="No team"
              options={teams.map((t: any) => ({ label: t.name, value: t.id }))}
              {...registerCreate('teamId')}
            />
          </div>
          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <Button variant="ghost" type="button" onClick={() => setIsInviteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isCreating}>
              Create Employee
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Employee Modal */}
      <Modal
        isOpen={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title={`Edit Member: ${editingUser?.firstName || ''} ${editingUser?.lastName || ''}`}
      >
        <form onSubmit={handleEditSubmit(onUpdateUser)} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="First Name"
              required
              {...registerEdit('firstName')}
              error={editErrors.firstName?.message}
            />
            <Input
              label="Last Name"
              required
              {...registerEdit('lastName')}
              error={editErrors.lastName?.message}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Direct Phone" {...registerEdit('phone')} />
            <Select
              label="Assigned Team"
              placeholder="Unassigned"
              options={teams.map((t: any) => ({ label: t.name, value: t.id }))}
              {...registerEdit('teamId')}
            />
          </div>
          {editingUser?.id !== currentUser?.id && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Role"
                options={[
                  { label: 'Sales Executive', value: 'SALES_EXECUTIVE' },
                  { label: 'Sales Manager', value: 'SALES_MANAGER' },
                  { label: 'Company Admin', value: 'COMPANY_ADMIN' },
                ]}
                {...registerEdit('role')}
              />
              <div className="flex items-center gap-2 pt-6">
                <input
                  id="edit-user-active"
                  type="checkbox"
                  {...registerEdit('isActive')}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <label htmlFor="edit-user-active" className="text-xs font-semibold text-slate-700">
                  Account Active
                </label>
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <Button variant="ghost" type="button" onClick={() => setEditingUser(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isUpdating}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create Team Modal */}
      <Modal
        isOpen={isTeamOpen}
        onClose={() => setIsTeamOpen(false)}
        title="Create Sales Team"
      >
        <form onSubmit={handleTeamSubmit(onCreateTeam)} className="space-y-4" noValidate>
          <Input
            label="Team Name"
            required
            placeholder="e.g. Enterprise West"
            {...registerTeam('name')}
            error={teamErrors.name?.message}
          />
          <Select
            label="Team Manager"
            placeholder="Unassigned"
            options={users
              .filter((u: any) => ['SALES_MANAGER', 'COMPANY_ADMIN'].includes(u.role))
              .map((u: any) => ({
                label: `${u.firstName} ${u.lastName}`,
                value: u.id,
              }))}
            {...registerTeam('managerId')}
          />
          <Textarea
            label="Description"
            placeholder="Territory or segment responsibilities..."
            {...registerTeam('description')}
          />
          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <Button variant="ghost" type="button" onClick={() => setIsTeamOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isCreatingTeam}>
              Create Team
            </Button>
          </div>
        </form>
      </Modal>

      {/* Pending Invitations */}
      {isAdmin && invitations.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            Pending Invitations ({invitations.length})
          </h3>
          <div className="divide-y divide-slate-100">
            {invitations.map((inv: any) => (
              <div
                key={inv.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-slate-800">
                    {inv.firstName} {inv.lastName}
                  </span>{' '}
                  <span className="text-slate-500">({inv.email})</span>
                  <span className="ml-2 inline-flex px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-semibold">
                    {inv.role}
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => revokeInvitation.mutate(inv.id)}
                  disabled={revokeInvitation.isPending}
                  leftIcon={<Trash2 className="w-3.5 h-3.5 text-rose-500" />}
                >
                  Revoke
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Email Invitation Modal */}
      <Modal
        isOpen={isEmailInviteOpen}
        onClose={() => setIsEmailInviteOpen(false)}
        title="Invite Teammate by Email"
      >
        {generatedInviteLink ? (
          <div className="space-y-4">
            <p className="text-xs text-slate-600">
              Invitation created. You can also copy and share this 72-hour invite link directly:
            </p>
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <input
                type="text"
                readOnly
                value={generatedInviteLink}
                aria-label="Generated invitation link"
                className="flex-1 bg-transparent text-xs text-slate-700 font-mono focus:outline-none"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  await navigator.clipboard.writeText(generatedInviteLink);
                  setCopiedLink(true);
                  setTimeout(() => setCopiedLink(false), 2000);
                }}
                leftIcon={copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              >
                {copiedLink ? 'Copied' : 'Copy'}
              </Button>
            </div>
            <div className="flex justify-end">
              <Button onClick={() => setIsEmailInviteOpen(false)}>Done</Button>
            </div>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await sendInvitation.mutateAsync({
                firstName: inviteFirstName,
                lastName: inviteLastName,
                email: inviteEmail,
                role: inviteRole,
                teamId: inviteTeamId || null,
              });
              if (res?.inviteLink) {
                setGeneratedInviteLink(res.inviteLink);
              } else {
                setIsEmailInviteOpen(false);
              }
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="First Name"
                required
                value={inviteFirstName}
                onChange={(e) => setInviteFirstName(e.target.value)}
              />
              <Input
                label="Last Name"
                required
                value={inviteLastName}
                onChange={(e) => setInviteLastName(e.target.value)}
              />
            </div>
            <Input
              label="Work Email"
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Role"
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
                options={[
                  { label: 'Sales Executive', value: 'SALES_EXECUTIVE' },
                  { label: 'Sales Manager', value: 'SALES_MANAGER' },
                  { label: 'Company Admin', value: 'COMPANY_ADMIN' },
                ]}
              />
              <Select
                label="Team (Optional)"
                placeholder="No Team"
                value={inviteTeamId}
                onChange={(e) => setInviteTeamId(e.target.value)}
                options={teams.map((t: any) => ({ label: t.name, value: t.id }))}
              />
            </div>
            <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
              <Button variant="ghost" type="button" onClick={() => setIsEmailInviteOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={sendInvitation.isPending}>
                Send Invitation
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
