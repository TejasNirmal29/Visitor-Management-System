import { CustomInputField } from "@/components/form/FormFields";
import { Button } from "@/components/ui/button";
import { Trash2 } from "lucide-react";
import { Controller } from "react-hook-form";
import { type FormValues } from "./PreSchedule";

export default function VisitorCard({
    index,
    field,
    control,
    remove,
    fieldsLength,
    categories,
}: any) {
    const categoryOptions = Array.isArray(categories) && categories.length > 0
        ? categories
        : [
            { id: "guest", label: "Guest" },
            { id: "contractor", label: "Contractor" },
            { id: "vendor", label: "Vendor" },
            { id: "technician", label: "Technician" },
            { id: "auditor", label: "Auditor" },
            { id: "consultant", label: "Consultant" },
            { id: "interviewee", label: "Interview Candidate" },
            { id: "delivery", label: "Delivery" },
        ];
   
    return (
        <div
            key={field.id}
            className="rounded-2xl bg-white border p-4 space-y-4"
        >
            <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">
                    Visitor {index + 1}
                </h3>

                {fieldsLength > 1 && (
                    <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={() => remove(index)}
                    >
                        <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <CustomInputField<FormValues>
                    name={`visitors.${index}.first_name`}
                    label="First Name"
                    placeholder="Rahul"
                    control={control}
                />

                <CustomInputField<FormValues>
                    name={`visitors.${index}.last_name`}
                    label="Last Name"
                    placeholder="Sharma"
                    control={control}
                />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <CustomInputField<FormValues>
                    name={`visitors.${index}.phone`}
                    label="Phone Number"
                    placeholder="+91 9876543210"
                    control={control}
                />

                <CustomInputField<FormValues>
                    name={`visitors.${index}.email`}
                    type="email"
                    label="Email"
                    placeholder="rahul@gmail.com"
                    control={control}
                />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                    <CustomInputField<FormValues>
                        name={`visitors.${index}.company`}
                        label="Company"
                        placeholder="Infosys"
                        control={control}
                    />
                    <Controller
                        name={`visitors.${index}.company`}
                        control={control}
                        render={({ field: compField }) => (
                            <label className="flex items-center gap-2 mt-1.5 text-xs text-slate-600 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={compField.value === "Individual / Personal"}
                                    onChange={(e) => {
                                        if (e.target.checked) {
                                            compField.onChange("Individual / Personal");
                                        } else if (compField.value === "Individual / Personal") {
                                            compField.onChange("");
                                        }
                                    }}
                                    className="size-3.5 rounded border-slate-300 text-maroon focus:ring-maroon"
                                />
                                <span>Visiting in a Personal / Individual capacity</span>
                            </label>
                        )}
                    />
                </div>

                <CustomInputField<FormValues>
                    name={`visitors.${index}.position`}
                    label="Position"
                    placeholder="Software Engineer"
                    control={control}
                    required={false}
                />
            </div>

            <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Visitor Category
                </label>
                <Controller
                    name={`visitors.${index}.visitor_category`}
                    control={control}
                    defaultValue="guest"
                    render={({ field: catField }) => (
                        <select
                            {...catField}
                            value={catField.value || "guest"}
                            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-gray-900 focus:border-maroon focus:outline-none focus:ring-1 focus:ring-maroon"
                        >
                            {categoryOptions.map((opt: any) => {
                                const id = typeof opt === "string" ? opt.toLowerCase() : opt.id;
                                const label = typeof opt === "string" ? opt : opt.label;
                                return (
                                    <option key={id} value={id}>
                                        {label}
                                    </option>
                                );
                            })}
                        </select>
                    )}
                />
            </div>

        </div>
    );
}