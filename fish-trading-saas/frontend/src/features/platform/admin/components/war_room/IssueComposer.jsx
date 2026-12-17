import React, { useState } from 'react';
import { Bold, Italic, Code, Link, List, Quote, Eye, Edit3, ShieldAlert, Clock, Tag } from 'lucide-react';
import { AttachmentUploader } from './AttachmentUploader';
import clsx from 'clsx';

export function IssueComposer({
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
  estimatedSLA
}) {
  const [activeTab, setActiveTab] = useState('write'); // 'write' or 'preview'

  const insertMarkdown = (syntax) => {
    if (activeTab !== 'write') return;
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
    
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + replacement.length, start + replacement.length);
    }, 10);
  };

  return (
    <div className="col-span-12 lg:col-span-5 bg-adminCard border border-adminBorder rounded-2xl p-6 overflow-y-auto custom-scrollbar flex flex-col max-h-[calc(92vh-178px)] gap-6">
      
      {/* Subject & Badges Header */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <span className={clsx(
              "text-[10px] font-bold px-2 py-0.5 rounded border tracking-wider uppercase",
              priority === 'critical' ? "bg-rose-500/10 text-rose-400 border-rose-500/20" :
              priority === 'high' ? "bg-amber-500/10 text-amber-400 border-amber-500/20" :
              "bg-adminAccentSoft text-adminAccentStrong border-adminAccent/30"
            )}>
              Priority: {priority}
            </span>
            <span className="text-[10px] bg-slate-800 text-adminText px-2 py-0.5 rounded border border-adminBorder uppercase font-medium">
              Severity: {severity}
            </span>
          </div>
          
          <div className="text-[10px] text-adminMuted flex items-center gap-1 font-mono">
            <Clock size={11} /> Est: {estimatedSLA?.replace(/^SLA:\s*/, "") || "Not configured"}
          </div>
        </div>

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

      {/* Editor Main Area */}
      <div className="flex-1 flex flex-col min-h-[500px] border border-adminBorder rounded-xl overflow-hidden bg-adminInput">
        {/* Editor Toolbar Header */}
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
                { icon: <Code size={13} />, action: 'code', label: 'Code Block' },
                { icon: <Link size={13} />, action: 'link', label: 'Insert Link' },
                { icon: <List size={13} />, action: 'list', label: 'Bullet List' },
                { icon: <Quote size={13} />, action: 'quote', label: 'Blockquote' },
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

        {/* Text Area vs Preview Screen */}
        <div className="flex-1 p-4 overflow-y-auto custom-scrollbar flex flex-col bg-white/[0.01]">
          {activeTab === 'write' ? (
            <textarea
              id="composer-textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Provide a detailed description of the incident... Use Markdown formatting."
              className="w-full flex-1 bg-transparent text-adminText text-xs focus:outline-none resize-none font-mono placeholder:text-adminMuted min-h-[300px]"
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

        {/* Editor Info Footer */}
        <div className="h-8 px-4 border-t border-adminBorder bg-adminElevated/60 flex items-center justify-between text-[10px] text-adminMuted shrink-0">
          <span>Markdown Enabled</span>
          <span className="font-mono">
            {description.split(/\s+/).filter(t => t).length} words | {description.length} chars
          </span>
        </div>
      </div>

      {/* Tags Input */}
      <div className="space-y-1">
        <label className="text-[11px] font-semibold text-adminMuted uppercase tracking-wider flex items-center gap-1">
          <Tag size={12} /> Tags (comma separated)
        </label>
        <input
          type="text"
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          placeholder="e.g. billing_api, l2_triage, auth_failure"
          className="w-full bg-adminCard border border-adminBorder rounded-lg px-3 py-2 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong/80 transition-all h-10"
        />
      </div>

      {/* Attachment Section */}
      <AttachmentUploader files={files} setFiles={setFiles} />

    </div>
  );
}
