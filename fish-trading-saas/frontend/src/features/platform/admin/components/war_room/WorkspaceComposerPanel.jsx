import React, { useState } from 'react';
import { Bold, Italic, Code, Link, List, Quote, Eye, Edit3, Shield, User, Clock, History, MessageSquare, Paperclip } from 'lucide-react';
import { AttachmentUploader } from './AttachmentUploader';
import clsx from 'clsx';

export function WorkspaceComposerPanel({
  mode, // 'create' | 'view' | 'edit' | 'escalate' | 'resolve'
  subject,
  setSubject,
  description,
  setDescription,
  applyTemplate,
  priority,
  severity,
  tags,
  setTags,
  files,
  setFiles,
  ticket,
  canWrite = true,
  onSendMessage,
  onUploadAttachment,
}) {
  const [activeTab, setActiveTab] = useState('write');
  const [feedFilter, setFeedFilter] = useState('all'); // 'all' | 'customer' | 'internal' | 'activity'
  const [replyText, setReplyText] = useState("");
  const [isInternal, setIsInternal] = useState(false);
  const [replyLoading, setReplyLoading] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);

  const isEditOrCreate = mode === 'create' || mode === 'edit';

  const insertMarkdown = (syntax) => {
    const textarea = document.getElementById('composer-textarea');
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    const selected = text.substring(start, end);
    
    let replacement = '';
    if (syntax === 'bold') replacement = `**${selected || 'bold text'}**`;
    else if (syntax === 'italic') replacement = `*${selected || 'italic text'}*`;
    else if (syntax === 'code') replacement = `\`\`\`\n${selected || 'code block'}\n\`\`\``;
    else if (syntax === 'link') replacement = `[${selected || 'link text'}](url)`;
    else if (syntax === 'list') replacement = `\n- ${selected || 'list item'}`;
    else if (syntax === 'quote') replacement = `\n> ${selected || 'quote'}`;

    const newText = text.substring(0, start) + replacement + text.substring(end);
    setDescription(newText);
  };

  const handleSendReply = async () => {
    if (!replyText.trim() || replyLoading) return;
    setReplyLoading(true);
    try {
      await onSendMessage(ticket.id, replyText, isInternal);
      setReplyText("");
    } finally {
      setReplyLoading(false);
    }
  };

  if (!isEditOrCreate && ticket) {
    const messages = Array.isArray(ticket.messages) ? ticket.messages : [];
    const activityLogs = Array.isArray(ticket.activity_logs) ? ticket.activity_logs : [];
    const attachments = Array.isArray(ticket.attachments) ? ticket.attachments : [];
    const filteredMessages = messages.filter((m) => {
      if (feedFilter === 'customer') return !m.is_internal;
      if (feedFilter === 'internal') return Boolean(m.is_internal);
      return true;
    });

    const handleAttachUpload = async (e) => {
      const f = e.target.files?.[0];
      if (!f || !onUploadAttachment) return;
      setUploadingFile(true);
      try {
        await onUploadAttachment(f);
      } finally {
        setUploadingFile(false);
        e.target.value = "";
      }
    };

    // VIEW / DISPLAY MODE
    return (
      <div className="col-span-12 lg:col-span-5 bg-adminCard border border-adminBorder rounded-2xl p-5 overflow-y-auto custom-scrollbar flex flex-col lg:max-h-[calc(92vh-178px)] gap-5">
        
        {/* Subject & Description Card */}
        <div className="space-y-3.5">
          <div className="border-b border-adminBorder pb-3">
            <span className="text-[10px] text-adminMuted font-mono block">SUBJECT</span>
            <h2 className="text-base font-bold text-adminText mt-1 leading-snug">{ticket.subject}</h2>
          </div>
          
          <div className="space-y-1">
            <span className="text-[10px] text-adminMuted font-mono block">DESCRIPTION</span>
            <div className="bg-adminInput border border-adminBorder rounded-xl p-4 text-xs text-adminText leading-relaxed whitespace-pre-wrap font-sans">
              {ticket.description || "No description provided."}
            </div>
          </div>

          {/* Attachments Row */}
          {(attachments.length > 0 || (canWrite && onUploadAttachment)) && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-adminMuted flex items-center gap-1">
                  <Paperclip size={11} /> Attachments ({attachments.length})
                </span>
                {canWrite && onUploadAttachment && (
                  <label className="text-[11px] font-semibold text-adminAccentStrong hover:underline cursor-pointer">
                    {uploadingFile ? "Uploading..." : "+ Add Attachment"}
                    <input type="file" className="hidden" disabled={uploadingFile} onChange={handleAttachUpload} />
                  </label>
                )}
              </div>
              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {attachments.map((att) => (
                    <a
                      key={att.id}
                      href={att.file_url || "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-adminBorder bg-adminInput px-2.5 py-1 text-[11px] text-adminText hover:border-adminAccentStrong"
                    >
                      <Paperclip size={11} className="text-adminAccentStrong" />
                      <span className="truncate max-w-[160px]">{att.filename}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Activity Timeline / Messages Feed */}
        <div className="flex-1 flex flex-col min-h-[280px] gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] text-adminMuted font-mono uppercase tracking-wider flex items-center gap-1.5">
              <MessageSquare size={11} className="text-adminAccentStrong" />
              Conversation & Activity
            </span>
            <div className="flex items-center gap-1 rounded-lg bg-adminInput border border-adminBorder p-0.5 text-[10px] font-semibold">
              {[
                { key: 'all', label: `All (${messages.length})` },
                { key: 'customer', label: 'Customer Replies' },
                { key: 'internal', label: 'Internal Notes' },
                { key: 'activity', label: `Audit (${activityLogs.length})` },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setFeedFilter(t.key)}
                  className={clsx(
                    "px-2 py-1 rounded-md transition-colors cursor-pointer",
                    feedFilter === t.key ? "bg-adminAccentSoft text-adminAccentStrong" : "text-adminMuted hover:text-adminText"
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          
          <div className="flex-1 bg-adminBg/70 border border-adminBorder rounded-xl p-4 overflow-y-auto custom-scrollbar space-y-3 max-h-[340px]">
            {feedFilter === 'activity' ? (
              activityLogs.length > 0 ? (
                activityLogs.map((log) => (
                  <div key={log.id} className="rounded-lg border border-adminBorder bg-adminCard p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-adminAccentStrong inline-flex items-center gap-1">
                        <History size={11} /> {log.actor}
                      </span>
                      <span className="text-[10px] font-mono text-adminMuted">
                        {log.timestamp ? new Date(log.timestamp).toLocaleString() : "—"}
                      </span>
                    </div>
                    <p className="text-adminText">{log.summary}</p>
                  </div>
                ))
              ) : (
                <div className="py-10 text-center text-xs text-adminMuted">
                  No structured ticket audit events logged yet.
                </div>
              )
            ) : filteredMessages.length > 0 ? (
              filteredMessages.map((msg, idx) => (
                <div 
                  key={msg.id || idx} 
                  className={clsx(
                    "p-3 rounded-lg border text-xs space-y-1.5 transition-all max-w-[92%]",
                    msg.is_internal 
                      ? "bg-adminWarning/5 border-adminWarning/30 text-adminText ml-auto" 
                      : "bg-adminCard border-adminBorder text-adminText mr-auto"
                  )}
                >
                  <div className="flex items-center justify-between gap-4 border-b border-adminBorder/70 pb-1">
                    <span className="font-bold flex items-center gap-1.5">
                      {msg.is_internal ? <Shield size={11} className="text-adminWarning" /> : <User size={11} className="text-adminInfo" />}
                      <span>{msg.author_name || "Support"}</span>
                      <span
                        className={clsx(
                          "text-[9px] px-1.5 py-0.2 rounded uppercase tracking-wider font-bold",
                          msg.is_internal
                            ? "bg-adminWarning/15 text-adminWarning"
                            : "bg-adminInfo/15 text-adminInfo"
                        )}
                      >
                        {msg.is_internal ? "Internal Note" : "Customer Visible"}
                      </span>
                    </span>
                    <span className="text-[9px] text-adminMuted font-mono">
                      {new Date(msg.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="leading-relaxed font-sans whitespace-pre-wrap">{msg.content}</p>
                </div>
              ))
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-adminMuted">
                <Clock className="w-7 h-7 mb-2 opacity-50" />
                <p className="text-xs">No matching messages logged yet. Send a reply below to begin.</p>
              </div>
            )}
          </div>
        </div>

        {/* Live Quick Reply Composer Box */}
        {canWrite ? (
          <div className={clsx(
            "border rounded-xl p-3.5 space-y-2.5 shrink-0 transition-colors",
            isInternal ? "bg-adminWarning/5 border-adminWarning/35" : "bg-adminCard border-adminBorder"
          )}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-adminText">Reply Composer</span>
                <span className={clsx("text-[10px] font-medium", isInternal ? "text-adminWarning" : "text-adminInfo")}>
                  {isInternal ? "Hidden from tenant (team only)" : "Visible to tenant"}
                </span>
              </div>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isInternal}
                  onChange={(e) => setIsInternal(e.target.checked)}
                  className="rounded border-adminBorder bg-adminBg text-adminWarning"
                />
                <span className="text-[10px] text-adminWarning font-bold flex items-center gap-1 uppercase tracking-wider">
                  <Shield size={10} /> Internal Note
                </span>
              </label>
            </div>
            
            <div className="flex gap-2">
              <textarea
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && replyText.trim()) {
                    e.preventDefault();
                    handleSendReply();
                  }
                }}
                placeholder={isInternal ? "Write an internal note visible only to platform staff..." : "Write a customer-visible response..."}
                className="flex-1 bg-adminInput border border-adminBorder rounded-lg p-2.5 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong resize-none h-16 custom-scrollbar"
              />
              <button
                type="button"
                onClick={handleSendReply}
                disabled={!replyText.trim() || replyLoading}
                className={clsx(
                  "px-4 text-xs font-bold rounded-lg transition-colors flex items-center justify-center shrink-0 h-16 cursor-pointer disabled:opacity-40",
                  isInternal
                    ? "bg-adminWarning text-adminCtaText hover:opacity-90"
                    : "bg-adminAccentStrong hover:bg-adminAccent text-adminCtaText"
                )}
              >
                {replyLoading ? <div className="w-4 h-4 border-2 border-adminCtaText border-t-transparent rounded-full animate-spin" /> : (isInternal ? "Post Note" : "Send Reply")}
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-adminBorder bg-adminInput px-3.5 py-2.5 text-[11px] text-adminMuted">
            Read-only mode: support write access is required to post replies or internal notes.
          </div>
        )}

      </div>
    );
  }

  // CREATE OR EDIT FORM MODE
  return (
    <div className="col-span-12 lg:col-span-5 bg-adminCard border border-adminBorder rounded-2xl p-5 overflow-y-auto custom-scrollbar flex flex-col lg:max-h-[calc(92vh-178px)] gap-5">
      
      {/* Estimated info badge header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold px-2 py-0.5 rounded border tracking-wider bg-adminAccentSoft text-adminAccentStrong border-adminAccent/30 uppercase">
            Priority: {priority}
          </span>
          <span className="text-[10px] bg-slate-800 text-adminText px-2 py-0.5 rounded border border-adminBorder uppercase font-medium">
            Severity: {severity}
          </span>
        </div>
        <div className="text-[10px] text-adminMuted flex items-center gap-1 font-mono">
          <Clock size={11} /> Response SLA: {priority === 'critical' ? '30m' : priority === 'high' ? '2h' : '12h'}
        </div>
      </div>

      {/* Subject Input */}
      <div className="space-y-1">
        <label className="text-xs font-semibold text-adminText">Issue Subject <span className="text-rose-500">*</span></label>
        <input
          type="text"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Brief, descriptive title summarizing the issue..."
          className="w-full bg-adminCard border border-adminBorder rounded-lg px-4 py-3 text-sm text-adminText focus:outline-none focus:border-adminAccentStrong/80 font-medium placeholder:text-adminMuted transition-all h-12"
        />
      </div>

      {/* Template Quick Selection */}
      <div className="space-y-1.5">
        <label className="text-[11px] font-semibold text-adminMuted uppercase tracking-wider">Load Template</label>
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: 'Technical', type: 'technical' },
            { label: 'Billing', type: 'billing' },
            { label: 'Voice AI', type: 'voice' },
            { label: 'Security', type: 'security' },
            { label: 'Inventory', type: 'inventory' },
            { label: 'Payment', type: 'payment' },
            { label: 'API Failure', type: 'api_failure' }
          ].map(tpl => (
            <button
              key={tpl.type}
              type="button"
              onClick={() => applyTemplate(tpl.type)}
              className="text-[10px] font-medium px-2.5 py-1 bg-adminElevated border border-adminBorder rounded-md text-adminText hover:bg-white/15 hover:text-adminText transition-colors"
            >
              {tpl.label}
            </button>
          ))}
        </div>
      </div>

      {/* Rich Markdown Area */}
      <div className="flex-1 flex flex-col min-h-[460px] border border-adminBorder rounded-xl overflow-hidden bg-adminInput">
        <div className="h-11 px-4 border-b border-adminBorder bg-adminCard flex items-center justify-between shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('write')}
              className={clsx(
                "text-xs px-3 py-1.5 rounded-md flex items-center gap-1.5 transition-colors font-medium",
                activeTab === 'write' ? "bg-white/10 text-adminText" : "text-adminMuted hover:text-adminText"
              )}
            >
              <Edit3 size={13} /> Write
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={clsx(
                "text-xs px-3 py-1.5 rounded-md flex items-center gap-1.5 transition-colors font-medium",
                activeTab === 'preview' ? "bg-white/10 text-adminText" : "text-adminMuted hover:text-adminText"
              )}
            >
              <Eye size={13} /> Preview
            </button>
          </div>

          {activeTab === 'write' && (
            <div className="flex items-center gap-2 border-l border-adminBorder pl-3">
              {[
                { icon: <Bold size={13} />, action: 'bold', label: 'Bold' },
                { icon: <Italic size={13} />, action: 'italic', label: 'Italic' },
                { icon: <Code size={13} />, action: 'code', label: 'Code' },
                { icon: <Link size={13} />, action: 'link', label: 'Link' },
                { icon: <List size={13} />, action: 'list', label: 'List' },
                { icon: <Quote size={13} />, action: 'quote', label: 'Quote' },
              ].map((btn, i) => (
                <button
                  key={i}
                  type="button"
                  title={btn.label}
                  onClick={() => insertMarkdown(btn.action)}
                  className="p-1.5 text-adminMuted hover:text-adminText hover:bg-adminElevated rounded transition-colors"
                >
                  {btn.icon}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 p-4 overflow-y-auto custom-scrollbar flex flex-col bg-white/[0.01]">
          {activeTab === 'write' ? (
            <textarea
              id="composer-textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Provide a detailed description of the incident... Use Markdown formatting."
              className="w-full flex-1 bg-transparent text-adminText text-xs focus:outline-none resize-none font-mono placeholder:text-adminMuted min-h-[220px]"
            />
          ) : (
            <div className="w-full flex-1 text-adminText text-xs font-sans whitespace-pre-wrap leading-relaxed select-text prose prose-invert">
              {description ? (
                description.split('\n').map((line, idx) => {
                  if (line.startsWith('### ')) return <h3 key={idx} className="text-sm font-bold text-adminText mt-3 mb-1.5">{line.substring(4)}</h3>;
                  if (line.startsWith('## ')) return <h2 key={idx} className="text-base font-bold text-adminText mt-4 mb-2">{line.substring(3)}</h2>;
                  if (line.startsWith('- ')) return <li key={idx} className="ml-4 list-disc">{line.substring(2)}</li>;
                  if (line.startsWith('> ')) return <blockquote key={idx} className="border-l-2 border-slate-600 pl-3 italic text-adminMuted my-2">{line.substring(2)}</blockquote>;
                  return <p key={idx} className="mb-2">{line}</p>;
                })
              ) : (
                <p className="text-adminMuted italic">Nothing to preview yet. Start typing in the Write tab.</p>
              )}
            </div>
          )}
        </div>

        <div className="h-8 px-4 border-t border-adminBorder bg-adminElevated/60 flex items-center justify-between text-[10px] text-adminMuted shrink-0">
          <span>Markdown Enabled</span>
          <span className="font-mono">
            {description.split(/\s+/).filter(t => t).length} words | {description.length} chars
          </span>
        </div>
      </div>

      {/* Tags Input */}
      <div className="space-y-1">
        <label className="text-[11px] font-semibold text-adminMuted uppercase tracking-wider">Tags (comma separated)</label>
        <input
          type="text"
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          placeholder="e.g. billing_api, l2_triage, auth_failure"
          className="w-full bg-adminCard border border-adminBorder rounded-lg px-3 py-2 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong/80 transition-all h-10"
        />
      </div>

      {/* Attachments Section */}
      <AttachmentUploader files={files} setFiles={setFiles} />

    </div>
  );
}
