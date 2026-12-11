"use client";

import React, { useCallback, useEffect, useState } from "react";
import { LoginView } from "@/components/LoginView";
import { DashboardApp } from "@/components/DashboardApp";

interface UserInfo {
  userId: string;
  email: string;
  name: string;
  role: string;
}

export default function HomePage() {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [checking, setChecking] = useState(true);

  const checkSession = useCallback(async () => {
    setChecking(true);
    try {
      const res = await fetch("/api/auth/me");
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-500 text-sm">
        Loading RUDRA SocialFlow AI...
      </div>
    );
  }

  if (!user) {
    return <LoginView onSuccess={() => void checkSession()} />;
  }

  return <DashboardApp user={user} onLogout={() => setUser(null)} />;
}
