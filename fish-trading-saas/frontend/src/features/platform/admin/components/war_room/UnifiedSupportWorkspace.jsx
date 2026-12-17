import React from 'react';
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { AlertTriangle, Sparkles, Play, X } from 'lucide-react';
import { useAuthStore } from "@/store/authStore";
import { PLATFORM_CAPABILITIES as C, hasPlatformCapability } from "../../config/platformRbac";
import { useSupportWorkspace } from "../../hooks/useSupportWorkspace";
import { WorkspaceMetadataPanel } from "./WorkspaceMetadataPanel";
import { WorkspaceComposerPanel } from "./WorkspaceComposerPanel";
import { TenantIntelligenceSidebar } from "./TenantIntelligenceSidebar";
import { WorkspaceFooterActions } from "./WorkspaceFooterActions";

export function UnifiedSupportWorkspace({ isOpen, mode: initialMode = 'create', ticket, agents = [], onClose, onSuccess }) {
  const { user } = useAuthStore();
  const canWrite = hasPlatformCapability(user, C.SUPPORT_WRITE);
  const canImpersonate = hasPlatformCapability(user, C.IMPERSONATE);

  const {
    workspaceMode, setWorkspaceMode,
    activeTicket,
    subject, setSubject,
    description, setDescription,
    tenantId, setTenantId,
    priority, setPriority,
    severity, setSeverity,
    category, setCategory,
    issueType, setIssueType,
    affectedModule, setAffectedModule,
    environment, setEnvironment,
    tags, setTags,
    branch, setBranch,
    subscriptionId, setSubscriptionId,
    department, setDepartment,
    escalationLevel, setEscalationLevel,
    source, setSource,
    channel, setChannel,
    flags, toggleFlag,
    files, setFiles,
    tenants,
    intelligence,
    loading,
    actionType,
    fetchingTenants,
    fetchingIntel,
    isDraftSaved,
    showCloseConfirm, setShowCloseConfirm,
    hasUnsavedChanges,
    applyTemplate,
    handleSubmit,
    handleSendMessage,
    handleAssignAgent,
    handleStatusChange,
    handleUploadAttachment,
    handleEscalate,
    handleResolve,
    handleCloseTicket,
    handleAssignSelf,
    handleImpersonateClick,
    handleCloseConfirm,
    getEstimatedSLA
  } = useSupportWorkspace({ isOpen, initialMode, ticket, onClose, onSuccess });

  if (!isOpen) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleCloseConfirm()}>
      <DialogContent className="w-full sm:w-[95vw] sm:max-w-[1520px] h-full sm:h-[92vh] sm:max-h-[92vh] max-h-[100vh] sm:rounded-2xl rounded-none p-0 overflow-hidden flex flex-col bg-adminBg border border-adminBorder shadow-2xl relative">
        
        {/* Unified Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-adminBorder bg-adminElevated shrink-0 flex flex-wrap items-center justify-between gap-3 z-10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="min-w-0">
              <DialogTitle className="text-sm font-bold text-adminText flex flex-wrap items-center gap-2">
                <Sparkles className="w-4 h-4 text-adminAccentStrong shrink-0" />
                <span>{workspaceMode === 'create' ? "Create Support Ticket" : workspaceMode === 'edit' ? "Edit Support Ticket" : "Support Ticket Workspace"}</span>
                {activeTicket && (
                  <span className="text-xs font-mono text-adminAccentStrong bg-adminAccentSoft px-1.5 py-0.5 rounded border border-adminAccent/30">
                    {activeTicket.ticket_number || `TKT-${activeTicket.id}`}
                  </span>
                )}
              </DialogTitle>
              <p className="text-[11px] text-adminMuted mt-0.5">Enterprise platform support operations, SLA monitoring, and audit trail.</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {workspaceMode === 'view' && activeTicket && canImpersonate && (
              <button
                type="button"
                onClick={handleImpersonateClick}
                className="px-3 py-1.5 bg-adminDanger/10 hover:bg-adminDanger/20 border border-adminDanger/30 text-adminDanger text-[11px] font-bold rounded-lg flex items-center gap-1.5 transition-all select-none cursor-pointer"
              >
                <Play size={11} /> Impersonate Tenant
              </button>
            )}

            <button
              type="button"
              onClick={handleCloseConfirm}
              aria-label="Close workspace dialog"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-adminMuted hover:text-adminText hover:bg-adminCard border border-transparent hover:border-adminBorder transition-all cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* 12-Column Responsive Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-12 gap-5 bg-adminBg min-w-0">
          
          <WorkspaceMetadataPanel
            mode={workspaceMode}
            tenantId={tenantId}
            setTenantId={setTenantId}
            tenants={tenants}
            fetchingTenants={fetchingTenants}
            category={category}
            setCategory={setCategory}
            issueType={issueType}
            setIssueType={setIssueType}
            affectedModule={affectedModule}
            setAffectedModule={setAffectedModule}
            environment={environment}
            setEnvironment={setEnvironment}
            priority={priority}
            setPriority={setPriority}
            severity={severity}
            setSeverity={setSeverity}
            source={source}
            setSource={setSource}
            channel={channel}
            setChannel={setChannel}
            flags={flags}
            toggleFlag={toggleFlag}
            branch={branch}
            setBranch={setBranch}
            subscriptionId={subscriptionId}
            setSubscriptionId={setSubscriptionId}
            department={department}
            setDepartment={setDepartment}
            escalationLevel={escalationLevel}
            setEscalationLevel={setEscalationLevel}
            estimatedSLA={getEstimatedSLA()}
            intelligence={intelligence}
            ticket={activeTicket}
            agents={agents}
            canWrite={canWrite}
            onAssignAgent={handleAssignAgent}
            onStatusChange={handleStatusChange}
          />

          <WorkspaceComposerPanel
            mode={workspaceMode}
            subject={subject}
            setSubject={setSubject}
            description={description}
            setDescription={setDescription}
            applyTemplate={applyTemplate}
            priority={priority}
            severity={severity}
            tags={tags}
            setTags={setTags}
            files={files}
            setFiles={setFiles}
            ticket={activeTicket}
            canWrite={canWrite}
            onSendMessage={handleSendMessage}
            onUploadAttachment={handleUploadAttachment}
            estimatedSLA={getEstimatedSLA()}
          />

          <TenantIntelligenceSidebar
            tenantId={tenantId}
            tenants={tenants}
            intelligence={intelligence}
            loading={fetchingIntel}
          />

        </div>

        {/* Unified Sticky Footer Actions */}
        <WorkspaceFooterActions
          mode={workspaceMode}
          setMode={setWorkspaceMode}
          category={category}
          priority={priority}
          severity={severity}
          loading={loading}
          actionType={actionType}
          canWrite={canWrite}
          onClose={handleCloseConfirm}
          onSubmit={handleSubmit}
          onAssignSelf={handleAssignSelf}
          onEscalate={handleEscalate}
          onResolve={handleResolve}
          onCloseTicket={handleCloseTicket}
          isDraftSaved={isDraftSaved}
          hasUnsavedChanges={hasUnsavedChanges}
          ticket={activeTicket}
        />

        {/* Safety Close Confirm Dialog Overlay */}
        {showCloseConfirm && (
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-adminCard border border-adminBorder rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-2xl">
              <div className="flex items-center gap-3 text-amber-400">
                <AlertTriangle size={24} />
                <h4 className="font-bold text-adminText">Unsaved Composer Changes</h4>
              </div>
              <p className="text-xs text-adminMuted leading-relaxed">
                You have active edits in the composer area. If you close this workspace, your updates will be kept in local draft cache, but current form changes will not be committed to the system.
              </p>
              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowCloseConfirm(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-adminMuted hover:text-adminText transition-colors"
                >
                  Keep Editing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCloseConfirm(false);
                    onClose();
                  }}
                  className="px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-500 text-adminText rounded-xl transition-all shadow-lg"
                >
                  Discard & Close
                </button>
              </div>
            </div>
          </div>
        )}

      </DialogContent>
    </Dialog>
  );
}
