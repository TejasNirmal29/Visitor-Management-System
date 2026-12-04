import LegalDocumentLayout from "./LegalDocumentLayout";
import type { LegalSectionLink } from "./LegalDocumentLayout";

export const PRIVACY_VERSION = "1.0";
export const PRIVACY_LAST_UPDATED = "December 1, 2026";

const SECTIONS: LegalSectionLink[] = [
  { id: "roles", label: "1. Data Controller vs. Data Processor" },
  { id: "info-collected", label: "2. Information We Collect" },
  { id: "payments", label: "3. Payment Processing (Razorpay)" },
  { id: "how-we-use", label: "4. How We Use Information" },
  { id: "retention-security", label: "5. Data Retention & Security" },
  { id: "rights-deletion", label: "6. Your Rights & Deletion Requests" },
  { id: "updates", label: "7. Updates to This Policy" },
];

export default function PrivacyPolicyPage() {
  return (
    <LegalDocumentLayout
      title="Privacy Policy"
      subtitle="This Privacy Policy explains how Iravya ('we', 'us') collects, uses, processes, and protects personal information across our VisitMi B2B SaaS Visitor Management platform."
      version={PRIVACY_VERSION}
      lastUpdated={PRIVACY_LAST_UPDATED}
      documentFileName={`Iravya-VisitMi-Privacy-Policy-v${PRIVACY_VERSION}`}
      sections={SECTIONS}
    >
      <section id="roles" className="scroll-mt-24">
        <h2 className="text-lg sm:text-xl font-bold text-maroon-dark mb-2 pb-1 border-b border-maroon/10">
          1. Our Role: Data Controller vs. Data Processor
        </h2>
        <p>
          Iravya operates in two distinct capacities depending on the category of data processed through VisitMi:
        </p>
        <ul className="list-disc pl-5 space-y-2 mt-2">
          <li>
            <strong>Organization &amp; Admin Data (Iravya as Data Controller):</strong> For account registration, billing, authentication, and platform administration, Iravya determines the purposes and means of processing.
          </li>
          <li>
            <strong>Visitor PII (Iravya as Data Processor):</strong> For visitor check-in records collected at a customer organization&apos;s premises, the subscribing Organization is the <strong>Data Controller</strong> and Iravya acts strictly as a <strong>Data Processor</strong> processing data on the Organization&apos;s instructions.
          </li>
        </ul>
      </section>

      <section id="info-collected" className="scroll-mt-24">
        <h2 className="text-lg sm:text-xl font-bold text-maroon-dark mb-2 pb-1 border-b border-maroon/10">
          2. Information We Collect
        </h2>
        <div className="space-y-4">
          <div>
            <h3 className="font-bold text-maroon">
              A. Organization &amp; Admin Data
            </h3>
            <ul className="list-disc pl-5 space-y-1 mt-1">
              <li>Organization name, branch details, admin/team member names, email addresses, and role assignments.</li>
              <li>Authentication and security metadata (hashed passwords, MFA settings, session logs, and audit trails).</li>
              <li>Billing contact details, GST/tax identifiers, and subscription plan history.</li>
            </ul>
          </div>
          <div>
            <h3 className="font-bold text-maroon">
              B. Visitor Personal Information (Visitor PII)
            </h3>
            <ul className="list-disc pl-5 space-y-1 mt-1">
              <li>Full name, phone number, email address, company/organization name, and host details.</li>
              <li>Visitor photographs, government-issued ID details/documents, vehicle registration numbers, and laptop/asset serial numbers, where configured by the host Organization.</li>
              <li>Check-in/check-out timestamps, gate/branch logs, and digital acknowledgments.</li>
            </ul>
          </div>
        </div>
      </section>

      <section id="payments" className="scroll-mt-24">
        <h2 className="text-lg sm:text-xl font-bold text-maroon-dark mb-2 pb-1 border-b border-maroon/10">
          3. Payment Processing (Razorpay)
        </h2>
        <p>
          All subscription payments and recurring mandates are processed securely by <strong>Razorpay</strong>. Iravya does <strong>not</strong> store your raw credit/debit card numbers, CVV, or UPI PINs on our servers. We retain only non-sensitive billing references (such as Razorpay customer/subscription IDs, plan status, invoice metadata, and consent audit timestamps) required to manage your subscription and comply with tax/accounting laws.
        </p>
      </section>

      <section id="how-we-use" className="scroll-mt-24">
        <h2 className="text-lg sm:text-xl font-bold text-maroon-dark mb-2 pb-1 border-b border-maroon/10">
          4. How We Use Information
        </h2>
        <ul className="list-disc pl-5 space-y-2">
          <li>To provide, operate, and maintain the VisitMi visitor management and security workflows.</li>
          <li>To process recurring subscriptions, generate GST-compliant invoices, and send billing notifications.</li>
          <li>To enforce role-based access control (RBAC), maintain immutable security audit logs, and prevent fraud or unauthorized access.</li>
          <li>To provide customer support and respond to legal or regulatory obligations.</li>
        </ul>
      </section>

      <section id="retention-security" className="scroll-mt-24">
        <h2 className="text-lg sm:text-xl font-bold text-maroon-dark mb-2 pb-1 border-b border-maroon/10">
          5. Data Retention &amp; Security
        </h2>
        <p>
          Iravya implements industry-standard technical and organizational safeguards, including encryption in transit (TLS), hashed credentials, tenant-isolated database access, and role-based permissions. Organization and visitor records are retained for as long as the Organization&apos;s account is active or as required by applicable law and the Organization&apos;s retention settings.
        </p>
      </section>

      <section id="rights-deletion" className="scroll-mt-24">
        <h2 className="text-lg sm:text-xl font-bold text-maroon-dark mb-2 pb-1 border-b border-maroon/10">
          6. Your Rights &amp; Deletion Requests
        </h2>
        <p>
          Organization admins may access, update, or export their organization&apos;s data from the VisitMi portal. Visitors seeking access, correction, or deletion of their check-in records should contact the host Organization they visited, as that Organization is the Data Controller for those records.
        </p>
      </section>

      <section id="updates" className="scroll-mt-24">
        <h2 className="text-lg sm:text-xl font-bold text-maroon-dark mb-2 pb-1 border-b border-maroon/10">
          7. Updates to This Policy
        </h2>
        <p>
          We may update this Privacy Policy periodically. Any material changes will be reflected by an updated version number and &quot;Last Updated&quot; date at the top of this page.
        </p>
      </section>
    </LegalDocumentLayout>
  );
}
