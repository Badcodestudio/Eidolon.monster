import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import ScrollToTop from "./ScrollToTop";
import { supabase } from "@/lib/supabase";
import { syncUserSession } from "./AuthModal";

const SITE_ORIGIN = "https://eidolon.monster";

// Layout 组件
function Layout() {
  const { pathname } = useLocation();

  // Keep the navbar's user info in step with the real Supabase session.
  useEffect(() => {
    void syncUserSession();
    const { data } = supabase.auth.onAuthStateChange(() => {
      void syncUserSession();
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Tell search engines the one official address of whichever page is showing (no query string).
  useEffect(() => {
    const href = `${SITE_ORIGIN}${pathname === "/" ? "/" : pathname.replace(/\/+$/, "")}`;
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "canonical";
      document.head.appendChild(link);
    }
    link.href = href;
  }, [pathname]);

  return (
    <>
      <ScrollToTop />
      <Outlet />
    </>
  );
}

export default Layout;
