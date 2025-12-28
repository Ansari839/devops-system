/**
 * Approvals Page
 *
 * T053: Page displaying the approval queue.
 */

import { ApprovalQueue } from '@/components/approvals';

export const metadata = {
  title: 'Approvals - DevOps Orchestrator',
  description: 'Manage pending approval requests',
};

export default function ApprovalsPage() {
  return (
    <main style={{ maxWidth: '800px', margin: '0 auto', padding: '20px' }}>
      <h1 style={{ marginBottom: '24px' }}>Approval Queue</h1>
      <p style={{ color: '#666', marginBottom: '24px' }}>
        Review and process pending approval requests for DevOps workflows.
      </p>
      <ApprovalQueue />
    </main>
  );
}
