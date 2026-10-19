import { api } from "../api";

export type BranchGate = {
  id: string;
  organization_id: string;
  branch_id: string;
  name: string;
  is_active: boolean;
};

export type BranchMember = {
  user_id: string;
  branch_id: string;
  access_role: "branch_admin" | "staff";
  first_name: string;
  last_name: string;
  email: string;
  account_role: string;
  gate_ids: string[];
};

export type OrganizationBranch = {
  id: string;
  organization_id: string;
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  pincode: string | null;
  is_active: boolean;
  gates: BranchGate[];
  members: BranchMember[];
};

export type BranchUser = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  account_role: string;
};

type ApiResponse<T> = { data: T; message?: string };
type BranchList = { branches: OrganizationBranch[] };

export const branchApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getOrganizationBranches: builder.query<ApiResponse<BranchList>, void>({
      query: () => "/api/v1/admin/branches",
      providesTags: ["Organizations", "Visitor"],
    }),
    createOrganizationBranch: builder.mutation<ApiResponse<OrganizationBranch>, {
      name: string; address?: string; city?: string; state?: string; country?: string; pincode?: string; gates?: string[];
    }>({
      query: (body) => ({ url: "/api/v1/admin/branches", method: "POST", body }),
      invalidatesTags: ["Organizations"],
    }),
    updateOrganizationBranch: builder.mutation<ApiResponse<OrganizationBranch>, { branchId: string; body: { name?: string; is_active?: boolean } }>({
      query: ({ branchId, body }) => ({ url: `/api/v1/admin/branches/${branchId}`, method: "PUT", body }),
      invalidatesTags: ["Organizations"],
    }),
    addBranchGate: builder.mutation<ApiResponse<BranchGate>, { branchId: string; name: string }>({
      query: ({ branchId, name }) => ({ url: `/api/v1/admin/branches/${branchId}/gates`, method: "POST", body: { name } }),
      invalidatesTags: ["Organizations"],
    }),
    updateBranchGate: builder.mutation<ApiResponse<BranchGate>, { branchId: string; gateId: string; body: { name?: string; is_active?: boolean } }>({
      query: ({ branchId, gateId, body }) => ({ url: `/api/v1/admin/branches/${branchId}/gates/${gateId}`, method: "PUT", body }),
      invalidatesTags: ["Organizations"],
    }),
  assignBranchMember: builder.mutation<ApiResponse<BranchMember>, { branchId: string; user_id: string; access_role: "staff"; gate_ids?: string[] }>({
      query: ({ branchId, ...body }) => ({ url: `/api/v1/admin/branches/${branchId}/members`, method: "POST", body }),
      invalidatesTags: ["Organizations"],
    }),
    createBranchManager: builder.mutation<ApiResponse<{ user_: BranchUser; temporary_password: string; branch: OrganizationBranch }>, { branchId: string; first_name: string; last_name: string; email: string; phone: string }>({
      query: ({ branchId, ...body }) => ({ url: `/api/v1/admin/branches/${branchId}/manager`, method: "POST", body }),
      invalidatesTags: ["Organizations"],
    }),
    assignExistingBranchManager: builder.mutation<ApiResponse<BranchMember>, { branchId: string; user_id: string }>({
      query: ({ branchId, user_id }) => ({ url: `/api/v1/admin/branches/${branchId}/manager/assign`, method: "POST", body: { user_id } }),
      invalidatesTags: ["Organizations", "Employees"],
    }),
    removeBranchMember: builder.mutation<ApiResponse<null>, { branchId: string; userId: string }>({
      query: ({ branchId, userId }) => ({ url: `/api/v1/admin/branches/${branchId}/members/${userId}`, method: "DELETE" }),
      invalidatesTags: ["Organizations"],
    }),
  }),
});

export const {
  useGetOrganizationBranchesQuery,
  useCreateOrganizationBranchMutation,
  useUpdateOrganizationBranchMutation,
  useAddBranchGateMutation,
  useUpdateBranchGateMutation,
  useAssignBranchMemberMutation,
  useRemoveBranchMemberMutation,
  useCreateBranchManagerMutation,
  useAssignExistingBranchManagerMutation,
} = branchApi;
