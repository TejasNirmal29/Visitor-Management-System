import { Link } from "react-router-dom";
import LegalDocumentLayout from "./LegalDocumentLayout";
import type { LegalSectionLink } from "./LegalDocumentLayout";

export const TERMS_VERSION = "1.0";
export const TERMS_LAST_UPDATED = "December 1, 2026";

const SECTIONS: LegalSectionLink[] = [
  { id: "acceptance", label: "1. Acceptance of Terms" },
  { id: "eligibility", label: "2. Eligibility & Account Registration" },
  { id: "services-use", label: "3. Services, Plan Limits & Acceptable Use" },
  { id: "customer-data", label: "4. Organization Data & Visitor PII" },
  { id: "billing-renewal", label: "5. Subscriptions, Billing, Auto-Renewal & Taxes" },
  { id: "cancellations-refunds", label: "6. Cancellation & Refund Policy" },
  { id: "intellectual-property", label: "7. Intellectual Property" },
  { id: "termination", label: "8. Suspension & Termination" },
  { id: "disclaimers-liability", label: "9. Disclaimers & Limitation of Liability" },
  { id: "governing-law", label: "10. Governing Law & Disputes" },
  { id: "changes-contact", label: "11. Changes to Terms & Contact" },
];

export default function TermsOfServicePage() {
  return (
    <LegalDocumentLayout
      title="Terms of Service"
      subtitle="These Terms of Service ('Terms') govern your organization's access to and use of VisitMi, a B2B Visitor Management System provided by Iravya. Please read these Terms carefully before creating an account or subscribing to a paid plan."
      version={TERMS_VERSION}
      lastUpdated={TERMS_LAST_UPDATED}
      documentFileName={`Iravya-VisitMi-Terms-of-Service-v${TERMS_VERSION}`}
      sections={SECTIONS}
    >
      {/* Key Billing Highlight Box */}
      <div className="rounded-xl border border-gold/50 bg-gold/10 p-4 sm:p-5 text-sm">
        <p className="font-bold text-maroon-dark mb-1">
          Summary of Subscription &amp; Auto-Renewal Terms
        </p>
        <p className="text-slate-700 leading-relaxed">
          Paid VisitMi plans are billed in advance on a recurring monthly or annual basis via Razorpay and automatically renew until canceled. You can cancel anytime from your <strong>Billing Settings</strong>; your access continues until the end of your current paid billing cycle.
        </p>
      </div>

      <section id="acceptance" className="scroll-mt-24">
        <h2 className="text-lg sm:text-xl font-bold text-maroon-dark mb-2 pb-1 border-b border-maroon/10">
          1. Acceptance of Terms
        </h2>
        <p>
          By registering an organization account, clicking &quot;Subscribe&quot;, &quot;Upgrade&quot;, or &quot;Renew&quot;, or otherwise accessing or using VisitMi (&quot;Services&quot;) provided by <strong>Iravya</strong> (&quot;Iravya&quot;, &quot;we&quot;, &quot;us&quot;), you agree to be bound by these Terms and our{" "}
          <Link to="/privacy" className="text-maroon hover:underline font-semibold">
            Privacy Policy
          </Link>
          . If you are entering into these Terms on behalf of a company, institution, or other legal entity (&quot;Organization&quot;), you represent and warrant that you have the legal authority to bind that Organization to these Terms.
        </p>
      </section>

      <section id="eligibility" className="scroll-mt-24">
        <h2 className="text-lg sm:text-xl font-bold text-maroon-dark mb-2 pb-1 border-b border-maroon/10">
          2. Eligibility &amp; Account Registration
        </h2>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong>Age &amp; Authority:</strong> You must be at least 18 years old and legally capable of entering into a binding contract to use VisitMi.
          </li>
          <li>
            <strong>Accurate Information:</strong> You agree to provide accurate, current, and complete organization, billing, and GST/tax information and to keep it updated in your portal settings.
          </li>
          <li>
            <strong>Account Security:</strong> You are responsible for safeguarding your login credentials, multi-factor authentication (MFA) devices, and all activities that occur under your Organization&apos;s user accounts.
          </li>
        </ul>
      </section>

      <section id="services-use" className="scroll-mt-24">
        <h2 className="text-lg sm:text-xl font-bold text-maroon-dark mb-2 pb-1 border-b border-maroon/10">
          3. Services, Plan Limits &amp; Acceptable Use
        </h2>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong>Scope of Service:</strong> Iravya provides VisitMi as a cloud-based B2B Visitor Management System, including visitor check-in/check-out, pre-scheduling, host notifications, branch &amp; gate management, vehicle and asset logging, analytics, and audit trails.
          </li>
          <li>
            <strong>Plan Quotas:</strong> Your use of the Services is subject to the quotas of your selected plan tier (such as maximum branches, team seats, monthly visitor volume, and storage capacity).
          </li>
          <li>
            <strong>Prohibited Conduct:</strong> You agree not to: (a) use VisitMi for any unlawful, fraudulent, or unauthorized surveillance purpose; (b) attempt to bypass security controls, rate limits, or tenant isolation; (c) reverse-engineer, scrape, or resell the Services without written permission from Iravya; or (d) upload malicious code or interfere with platform availability.
          </li>
        </ul>
      </section>

      <section id="customer-data" className="scroll-mt-24">
        <h2 className="text-lg sm:text-xl font-bold text-maroon-dark mb-2 pb-1 border-b border-maroon/10">
          4. Organization Data &amp; Visitor PII
        </h2>
        <p>
          As between you and Iravya, your Organization retains all ownership rights to the data, visitor logs, photos, ID records, and configurations you submit to VisitMi (&quot;Customer Data&quot;). When you collect Visitor Personal Identifiable Information (PII) using VisitMi, your Organization acts as the <strong>Data Controller</strong> and Iravya acts as a <strong>Data Processor</strong>. You are solely responsible for providing any legally required privacy notices to your visitors and obtaining any necessary visitor consents at check-in.
        </p>
      </section>

      <section id="billing-renewal" className="scroll-mt-24">
        <h2 className="text-lg sm:text-xl font-bold text-maroon-dark mb-2 pb-1 border-b border-maroon/10">
          5. Subscriptions, Billing, Auto-Renewal &amp; Taxes
        </h2>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong>Upfront Recurring Fees:</strong> Paid subscriptions are billed in advance on a recurring monthly or annual basis, as selected at checkout. Payments are processed securely through <strong>Razorpay</strong>.
          </li>
          <li>
            <strong>Automatic Renewal:</strong> By subscribing, you authorize Iravya and Razorpay to store your payment method (or recurring mandate) and automatically charge the applicable subscription fee plus taxes at the start of each renewal cycle until you cancel.
          </li>
          <li>
            <strong>Taxes (GST):</strong> All stated plan prices are exclusive of applicable Goods and Services Tax (GST) or other statutory levies unless explicitly stated otherwise. Applicable GST is calculated and displayed at checkout prior to payment authorization.
          </li>
          <li>
            <strong>Upgrades &amp; Proration:</strong> Mid-cycle plan upgrades may be charged immediately on a prorated basis or scheduled for your next billing date, as clearly shown in your Billing Settings before you confirm.
          </li>
          <li>
            <strong>Price Changes:</strong> Iravya may update subscription pricing from time to time. We will provide at least 30 days&apos; advance notice of any price increase before it takes effect on your next renewal. Your continued subscription after the effective date constitutes acceptance of the new price.
          </li>
          <li>
            <strong>Failed Payments &amp; Grace Period:</strong> If an automatic renewal payment fails, Iravya may retry the charge and grant a limited grace period. If payment remains unresolved, Iravya may restrict or suspend paid features (billing-only mode) until payment is completed.
          </li>
        </ul>
      </section>

      <section id="cancellations-refunds" className="scroll-mt-24">
        <h2 className="text-lg sm:text-xl font-bold text-maroon-dark mb-2 pb-1 border-b border-maroon/10">
          6. Cancellation &amp; Refund Policy
        </h2>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong>Cancel Anytime:</strong> You may cancel your subscription&apos;s auto-renewal at any time from your <strong>Billing Settings</strong> inside the VisitMi portal (for Organization Admins).
          </li>
          <li>
            <strong>Access After Cancellation:</strong> Canceling stops future recurring charges. Your Organization will continue to have full access to your paid plan benefits until the end of your current pre-paid billing cycle.
          </li>
          <li>
            <strong>No Partial Refunds:</strong> Except where required by applicable law, all subscription fees are non-refundable once charged. We do not issue partial-month, partial-year, or unused-time refunds or credits.
          </li>
          <li>
            <strong>Termination for Cause:</strong> If your account is suspended or terminated due to a violation of these Terms, you are not entitled to a refund for any remaining portion of your billing cycle.
          </li>
        </ul>
      </section>

      <section id="intellectual-property" className="scroll-mt-24">
        <h2 className="text-lg sm:text-xl font-bold text-maroon-dark mb-2 pb-1 border-b border-maroon/10">
          7. Intellectual Property
        </h2>
        <p>
          Iravya and its licensors own all right, title, and interest in and to VisitMi and the Services, including all software, user interfaces, designs, trademarks, logos, and documentation. Nothing in these Terms grants you any right to use Iravya&apos;s or VisitMi&apos;s trademarks or intellectual property except as necessary to use the Services as permitted herein.
        </p>
      </section>

      <section id="termination" className="scroll-mt-24">
        <h2 className="text-lg sm:text-xl font-bold text-maroon-dark mb-2 pb-1 border-b border-maroon/10">
          8. Suspension &amp; Termination
        </h2>
        <p>
          You may stop using the Services or cancel your subscription at any time. Iravya reserves the right to suspend or terminate your access immediately if: (a) you materially breach these Terms; (b) your account poses a security risk to the platform or other customers; or (c) required to do so by law or payment-network rules.
        </p>
      </section>

      <section id="disclaimers-liability" className="scroll-mt-24">
        <h2 className="text-lg sm:text-xl font-bold text-maroon-dark mb-2 pb-1 border-b border-maroon/10">
          9. Disclaimers &amp; Limitation of Liability
        </h2>
        <p className="mb-2">
          <strong>Disclaimer:</strong> THE SERVICES ARE PROVIDED &quot;AS IS&quot; AND &quot;AS AVAILABLE&quot; WITHOUT WARRANTIES OF ANY KIND, WHETHER EXPRESS, IMPLIED, OR STATUTORY, INCLUDING IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, OR NON-INFRINGEMENT.
        </p>
        <p>
          <strong>Limitation of Liability:</strong> TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, IRAVYA SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR ANY LOSS OF PROFITS, REVENUE, OR DATA. IRAVYA&apos;S TOTAL AGGREGATE LIABILITY ARISING OUT OF OR RELATED TO THESE TERMS SHALL NOT EXCEED THE TOTAL SUBSCRIPTION FEES PAID BY YOUR ORGANIZATION TO IRAVYA IN THE TWELVE (12) MONTHS IMMEDIATELY PRECEDING THE EVENT GIVING RISE TO LIABILITY.
        </p>
      </section>

      <section id="governing-law" className="scroll-mt-24">
        <h2 className="text-lg sm:text-xl font-bold text-maroon-dark mb-2 pb-1 border-b border-maroon/10">
          10. Governing Law &amp; Disputes
        </h2>
        <p>
          These Terms are governed by and construed in accordance with the laws of India, without regard to conflict-of-law principles. Any disputes arising out of or relating to these Terms or the Services shall be subject to the exclusive jurisdiction of the competent courts in India.
        </p>
      </section>

      <section id="changes-contact" className="scroll-mt-24">
        <h2 className="text-lg sm:text-xl font-bold text-maroon-dark mb-2 pb-1 border-b border-maroon/10">
          11. Changes to Terms &amp; Contact
        </h2>
        <p>
          Iravya may revise these Terms from time to time. When we make material changes, we will update the Version and Effective Date above and notify Organization Admins via the VisitMi portal or email. Continued use of the Services after revised Terms take effect constitutes your acceptance. For billing or legal inquiries, please contact support through the Help section in your VisitMi portal.
        </p>
      </section>
    </LegalDocumentLayout>
  );
}
