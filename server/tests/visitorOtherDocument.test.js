import test, { describe } from "node:test";
import assert from "node:assert/strict";
import { formatDocTypeName } from "../services/visitorService.js";

describe("Visitor Government ID Other Document Type Validation", () => {
  test("formatDocTypeName returns mapped names for standard types", () => {
    assert.equal(formatDocTypeName("aadhaar"), "Aadhaar Card");
    assert.equal(formatDocTypeName("pan"), "PAN Card");
    assert.equal(formatDocTypeName("passport"), "Passport");
    assert.equal(formatDocTypeName("driving_license"), "Driving License");
  });

  test("formatDocTypeName returns custom name for other type", () => {
    assert.equal(formatDocTypeName("other", "Voter ID"), "Voter ID");
    assert.equal(formatDocTypeName("other", "College Identity Card"), "College Identity Card");
    assert.equal(formatDocTypeName("other", null), "Other ID");
    assert.equal(formatDocTypeName("other", ""), "Other ID");
  });

  test("checkInService validates other document requirements", async () => {
    const { checkInService } = await import("../services/visitorService.js");

    const validPhoto = {
      path: "/tmp/synthetic-photo.jpg",
      size: 1024,
    };

    const basePayload = {
      first_name: "Rahul",
      last_name: "Sharma",
      email: "rahul@example.com",
      phone: "9876543210",
      company: "Acme Corp",
      employee_id: "other",
      purpose: "Client Meeting",
      other_person_name: "Host Person",
      other_person_phone: "9123456789",
    };

    const orgPlan = {
      organization_id: "00000000-0000-0000-0000-000000000000",
      organization_admin_email: "admin@example.com",
      checkin_form_config: {
        require_id_document: false,
      },
    };

    // 1. Invalid doc type rejected
    await assert.rejects(
      () =>
        checkInService(
          { ...basePayload, id_document_type: "invalid_type", id_document_number: "ABC123" },
          validPhoto,
          "127.0.0.1",
          orgPlan,
        ),
      {
        message: /Invalid ID document type selected/,
      },
    );

    // 2. 'other' without id_document_name rejected
    await assert.rejects(
      () =>
        checkInService(
          { ...basePayload, id_document_type: "other", id_document_number: "ABC123" },
          validPhoto,
          "127.0.0.1",
          orgPlan,
        ),
      {
        message: /Enter the document name for the other ID proof/,
      },
    );

    // 3. 'other' without id_document_number rejected
    await assert.rejects(
      () =>
        checkInService(
          { ...basePayload, id_document_type: "other", id_document_name: "Voter Card" },
          validPhoto,
          "127.0.0.1",
          orgPlan,
        ),
      {
        message: /Enter the document number for the selected ID proof/,
      },
    );

    // 4. Policy requires id document -> rejected if missing doc name
    const strictOrgPlan = {
      ...orgPlan,
      checkin_form_config: {
        require_id_document: true,
      },
    };
    await assert.rejects(
      () =>
        checkInService(
          { ...basePayload, id_document_type: "other", id_document_number: "ABC123" },
          validPhoto,
          "127.0.0.1",
          strictOrgPlan,
        ),
      {
        message: /Government ID document type, name, and number are required/,
      },
    );

    // 5. Policy requires id document upload -> also enforces id document details
    const uploadStrictOrgPlan = {
      ...orgPlan,
      checkin_form_config: {
        require_id_document_upload: true,
      },
    };
    await assert.rejects(
      () =>
        checkInService(
          { ...basePayload, id_document_type: null },
          validPhoto,
          "127.0.0.1",
          uploadStrictOrgPlan,
        ),
      {
        message: /Government ID document type, name, and number are required/,
      },
    );
  });
});
