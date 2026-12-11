import { OAuthCallback } from "@/components/auth/oauth-callback";
import { withScreenBoundary } from "@/components/screen-boundary";

function AuthCallbackRoute() {
  return <OAuthCallback />;
}

export default withScreenBoundary(AuthCallbackRoute);
