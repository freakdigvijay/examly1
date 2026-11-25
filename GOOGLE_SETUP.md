# Enable Google sign-in

Google sign-in is optional. Email/password and one-click demos work without it.

1. In Google Cloud Console, create an OAuth 2.0 Client ID of type **Web application**.
2. Add your site origin as an authorized JavaScript origin, for example `https://your-domain.com`.
3. Add this exact redirect URI under **Authorized redirect URIs**:
   `https://your-domain.com/api/auth/google/callback`
4. Add these environment variables to `.env` and restart the app:

```env
GOOGLE_CLIENT_ID=your-client-id
GOOGLE_CLIENT_SECRET=your-client-secret
NEXT_PUBLIC_SITE_URL=https://your-domain.com
```

`NEXT_PUBLIC_SITE_URL` should match the origin registered with Google. If it is omitted, the app uses the incoming request origin.

The flow uses the OAuth 2.0 authorization-code flow with PKCE (S256), verifies the OAuth state, requires a verified Google email, links by email when possible, and creates an Examly session on success. If Google accounts are not configured, the button displays a clear setup message and email sign-in remains available.
