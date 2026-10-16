import type { AdminSubHeadingProp } from "@/types"
import { ArrowLeft } from "lucide-react"
import { Link } from "react-router-dom"


export default function AdminSubHeader({ showBack = true, to, heading, subh }: AdminSubHeadingProp) {
    return (
        <div className="h-auto sm:h-18 bg-white px-4 py-3 shadow-md sm:px-10 sm:py-0 flex gap-3 sm:gap-4 items-center">
            {
                showBack && (
                    <Link to={to} aria-label="Back to previous page" className="bg-gold hover:bg-gold-dark p-2 rounded-full shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                        <ArrowLeft size={18} className="text-maroon" />
                    </Link>
                )
            }

            <div className="-space-y-1 min-w-0">
                <h1 className="text-base sm:text-lg truncate">{heading}</h1>
                <p className="text-xs sm:text-sm text-gray-500 leading-tight">{subh}</p>
            </div>
        </div>
    )
}

