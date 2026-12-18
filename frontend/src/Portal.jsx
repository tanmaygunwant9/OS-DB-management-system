import React, { useEffect, useState } from "react";
import { ArrowRight, Layers } from "lucide-react";
import App from "./App";
import { supabase } from "./services/supabase";

export default function Portal() {
  const [session, setSession] = useState(undefined);
  const [register, setRegister] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, current) => {
        setSession(current);
        if (event === "SIGNED_OUT") {
          setRegister(false);
          setMessage("");
        }
      },
    );
    return () => subscription.unsubscribe();
  }, []);
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setBusy(true);
    setMessage("");
    try {
      const credentials = {
        email: values.email.trim(),
        password: values.password,
      };
      const { data, error } = register
        ? await supabase.auth.signUp({
          ...credentials,
          options: {
            data: { username: values.name.trim() },
            emailRedirectTo: location.origin + "/",
          },
        })
        : await supabase.auth.signInWithPassword(credentials);
      if (error) throw error;
      if (!data.session) {
        setMessage("Check your email to confirm your account, then sign in.");
        setRegister(false);
      }
      form.reset();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  if (session) {
    const u = session.user;
    const username = typeof u.user_metadata?.username === "string"
      ? u.user_metadata.username
      : u.email.split("@")[0];
    return (
      <App
        key={u.id}
        user={{ id: u.id, username: username.slice(0, 32), email: u.email }}
      />
    );
  }
  return (
    <div className="min-h-screen grid place-items-center bg-slate-950 text-white p-5">
      <section className="max-w-md w-full p-7 rounded-3xl bg-slate-900 border border-slate-700 shadow-xl">
        <div className="flex gap-3 items-center text-sky-300 font-semibold">
          <Layers /> OS-DB Manager
        </div>
        <h1 className="text-3xl font-bold tracking-tight mt-7 mb-2">
          {register ? "Create an account" : "Sign in"}
        </h1>
        {!supabase
          ? (
            <p>
              Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in Vercel,
              then redeploy.
            </p>
          )
          : session === undefined
          ? <p>Checking session…</p>
          : (
            <>
              <p className="text-sm text-slate-300 mb-6">
                Run simulations and save your progress in your own workspace.
              </p>
              <form className="space-y-4" onSubmit={submit}>
                {register && (
                  <label className="block text-sm">
                    Display name<input
                      className="w-full mt-2 p-3 bg-slate-800 border border-slate-600 rounded-xl"
                      name="name"
                      required
                      maxLength={32}
                      autoComplete="nickname"
                    />
                  </label>
                )}
                <label className="block text-sm">
                  Email<input
                    className="w-full mt-2 p-3 bg-slate-800 border border-slate-600 rounded-xl"
                    type="email"
                    name="email"
                    required
                    autoComplete="email"
                  />
                </label>
                <label className="block text-sm">
                  Password<input
                    className="w-full mt-2 p-3 bg-slate-800 border border-slate-600 rounded-xl"
                    type="password"
                    name="password"
                    required
                    minLength={8}
                    autoComplete={register
                      ? "new-password"
                      : "current-password"}
                  />
                </label>
                {message && (
                  <p role="status" className="text-sm text-amber-300">
                    {message}
                  </p>
                )}
                <button
                  disabled={busy}
                  className="flex items-center gap-2 justify-center bg-sky-300 text-slate-950 font-bold p-3 rounded-xl w-full"
                >
                  {busy
                    ? "Please wait…"
                    : register
                    ? "Create account"
                    : "Sign in"} <ArrowRight size={18} />
                </button>
              </form>
              <button
                className="text-sky-300 text-sm mt-5"
                disabled={busy}
                onClick={() => {
                  setRegister(!register);
                  setMessage("");
                }}
              >
                {register
                  ? "Already registered? Sign in"
                  : "New here? Create an account"}
              </button>
            </>
          )}
      </section>
    </div>
  );
}
