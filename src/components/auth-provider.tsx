"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  onAuthStateChanged,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from "firebase/auth";
import { getFirebaseClientAuth } from "@/lib/firebase/client";
import {
  ensurePersonalOrganizationForUser,
  getWorkspaceProfileData,
  type WorkspaceProfileData,
} from "@/modules/organizations/service";

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  workspace: WorkspaceProfileData | null;
  loading: boolean;
  error: string | null;
  refreshWorkspace: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadWorkspaceForUser = useCallback(async (fbUser: FirebaseUser) => {
    try {
      setError(null);
      const { organizationId } = await ensurePersonalOrganizationForUser({
        userId: fbUser.uid,
        userName: fbUser.displayName || fbUser.email?.split("@")[0] || "Psicólogo(a)",
        userEmail: fbUser.email ?? "",
        emailVerified: fbUser.emailVerified,
      });
      const data = await getWorkspaceProfileData({
        userId: fbUser.uid,
        organizationId,
      });
      setWorkspace(data);
    } catch (err) {
      console.error("[auth] Failed to load workspace:", err);
      setError(
        "Não foi possível carregar seu consultório no Firestore. Verifique sua conexão e tente novamente.",
      );
    }
  }, []);

  useEffect(() => {
    let auth;
    try {
      auth = getFirebaseClientAuth();
    } catch (err) {
      console.error("[auth] Firebase init error:", err);
      setError(
        err instanceof Error ? err.message : "Erro ao inicializar Firebase.",
      );
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setWorkspace(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      await loadWorkspaceForUser(fbUser);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [loadWorkspaceForUser]);

  const refreshWorkspace = useCallback(async () => {
    if (!firebaseUser) return;
    await firebaseUser.reload().catch(() => {});
    await loadWorkspaceForUser(firebaseUser);
  }, [firebaseUser, loadWorkspaceForUser]);

  const signOut = useCallback(async () => {
    const auth = getFirebaseClientAuth();
    await firebaseSignOut(auth);
    setWorkspace(null);
    setFirebaseUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        workspace,
        loading,
        error,
        refreshWorkspace,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth deve ser usado dentro de <AuthProvider>.");
  }
  return ctx;
}
