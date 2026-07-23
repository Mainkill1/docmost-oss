import { useEffect } from "react";
import useCurrentUser from "@/features/user/hooks/use-current-user.ts";
import { getPostLoginRedirect } from "@/lib/app-route.ts";
import { useNavigate } from "react-router-dom";

export function useRedirectIfAuthenticated() {
  const currentUserQuery = useCurrentUser();
  const { data, isLoading } = currentUserQuery;
  const navigate = useNavigate();

  useEffect(() => {
    if (data && data?.user) {
      navigate(getPostLoginRedirect());
    }
  }, [isLoading, data]);

  return currentUserQuery;
}
