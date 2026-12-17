import React, { useState } from "react";
import CompanyTable from "../components/CompanyTable";
import TenantIntelligenceDrawer from "../components/TenantIntelligenceDrawer";
import { AdminPageHeader, AdminCard } from "../components/AdminUi";

export default function CompaniesPage() {
  const [selectedTenantId, setSelectedTenantId] = useState(null);

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto pb-10">
      <AdminPageHeader
        title="Tenant Intelligence"
        badge="Directory"
        subtitle="Live monitoring, subscription posture, and diagnostic controls for all tenant workspaces."
      />

      <AdminCard noPadding className="overflow-hidden">
        <div className="overflow-x-auto">
          <CompanyTable onSelectTenant={(id) => setSelectedTenantId(id)} />
        </div>
      </AdminCard>

      <TenantIntelligenceDrawer
        tenantId={selectedTenantId}
        onClose={() => setSelectedTenantId(null)}
      />
    </div>
  );
}
