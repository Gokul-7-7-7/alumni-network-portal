import { useNavigate } from "react-router-dom";
import { useAppDispatch } from "../store/hooks";
import { logoutWithApi } from "../store/portalSlice";

interface PortalHeaderProps {
  roleBadge: string;
  userLabel: string;
  primaryActionLabel: string;
  onPrimaryAction: () => void;
}

export function PortalHeader({
  roleBadge,
  userLabel,
  primaryActionLabel,
  onPrimaryAction,
}: PortalHeaderProps) {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  async function handleLogout() {
    await dispatch(logoutWithApi());
    navigate("/login");
  }

  return (
    <header className="w-full bg-white border-b border-gray-200">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-8 min-h-16 py-2.5 sm:py-0 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-[10px]">
          <div
            className="w-8 h-8 rounded-[6px] bg-blue-600 text-white text-[13px] font-bold leading-[18px] flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            AP
          </div>
          <span className="text-[15px] font-semibold leading-5 text-gray-900 whitespace-nowrap">
            Alumni Portal
          </span>
          <span className="h-[22px] px-2 rounded-full bg-blue-50 text-blue-700 text-[11px] font-semibold leading-[15px] inline-flex items-center justify-center whitespace-nowrap">
            {roleBadge}
          </span>
        </div>

        <div className="flex items-center gap-[10px]">
          <span className="hidden sm:inline text-[13px] font-medium leading-[18px] text-gray-600 whitespace-nowrap">
            {userLabel}
          </span>
          <button
            type="button"
            onClick={onPrimaryAction}
            className="h-[34px] px-[14px] rounded-[6px] bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-semibold leading-4 cursor-pointer whitespace-nowrap transition-colors"
          >
            {primaryActionLabel}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="h-[34px] px-[14px] rounded-[6px] bg-white hover:bg-gray-50 border border-gray-200 text-gray-900 text-[12px] font-semibold leading-4 cursor-pointer whitespace-nowrap transition-colors"
          >
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}
