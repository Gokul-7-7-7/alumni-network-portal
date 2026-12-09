import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { connectPortalSocket, disconnectPortalSocket, getStoredTokens } from "./api/client";
import { ToastHost } from "./components/ToastHost";
import { AdminDashboardPage } from "./pages/AdminDashboardPage";
import { AlumniDashboardPage } from "./pages/AlumniDashboardPage";
import { LoginPage } from "./pages/LoginPage";
import { StudentDashboardPage } from "./pages/StudentDashboardPage";
import { useAppDispatch, useAppSelector } from "./store/hooks";
import { showToast, syncPortalFromApi } from "./store/portalSlice";

function RealtimeSyncBridge() {
  const dispatch = useAppDispatch();
  const session = useAppSelector((state) => state.portal.session);

  useEffect(() => {
    const tokens = getStoredTokens();
    if (!session || !tokens?.accessToken) {
      disconnectPortalSocket();
      return;
    }

    const cleanup = connectPortalSocket(tokens.accessToken, {
      onSync: () => {
        void dispatch(syncPortalFromApi());
      },
      onMessage: () => {
        void dispatch(syncPortalFromApi());
      },
      onNotification: (payload) => {
        if (payload?.title) {
          dispatch(showToast({ message: payload.title, variant: "default" }));
        }
        void dispatch(syncPortalFromApi());
      },
    });

    return cleanup;
  }, [session, dispatch]);

  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <RealtimeSyncBridge />
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/alumni" element={<AlumniDashboardPage />} />
        <Route path="/student" element={<StudentDashboardPage />} />
        <Route path="/admin" element={<AdminDashboardPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
      <ToastHost />
    </BrowserRouter>
  );
}
