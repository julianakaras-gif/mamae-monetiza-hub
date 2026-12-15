import { Outlet, useLocation } from "react-router-dom";
import AppSidebar from "./AppSidebar";
import SerenaFAB from "./SerenaFAB";
import BottomNav from "./BottomNav";
import { useAuth } from "@/hooks/useAuth";
import { accessEndedMessage } from "@/lib/access";

const AppLayout = () => {
  const isChat = useLocation().pathname.startsWith("/chat/");
  const { readOnly, profile } = useAuth();
  return (
    <div className="flex min-h-screen w-full">
      <div className="hidden md:block">
        <AppSidebar />
      </div>
      <main className={`flex-1 min-w-0 overflow-auto ${isChat ? "" : "pb-[calc(4rem+var(--safe-bottom))] md:pb-0"}`}>
        {readOnly && !isChat && (
          <div role="status" className="m-4 md:mx-8 md:mt-8 mb-0 rounded-xl border border-border bg-muted px-4 py-3 text-sm text-foreground">
            {accessEndedMessage(profile?.access_until)}
          </div>
        )}
        <Outlet />
      </main>
      <div className={isChat ? "block" : "hidden md:block"}>
        <SerenaFAB />
      </div>
      <BottomNav />
    </div>
  );
};

export default AppLayout;
