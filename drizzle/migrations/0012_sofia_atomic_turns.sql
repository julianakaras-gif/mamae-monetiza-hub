ALTER TABLE public.sofia_diagnostics ADD COLUMN lease_token uuid, ADD COLUMN lease_until timestamptz;
CREATE FUNCTION public.sofia_begin(p_session uuid, p_user uuid, p_project uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d public.sofia_diagnostics; token uuid := gen_random_uuid();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.agent_sessions WHERE id=p_session AND user_id=p_user AND agent_id='sofia' AND project_id=p_project) THEN RAISE EXCEPTION 'Sessão inválida'; END IF;
  INSERT INTO public.sofia_diagnostics(session_id,user_id,project_id) VALUES(p_session,p_user,p_project) ON CONFLICT DO NOTHING;
  SELECT * INTO d FROM public.sofia_diagnostics WHERE session_id=p_session FOR UPDATE;
  IF d.lease_until > now() THEN RETURN jsonb_build_object('busy',true); END IF;
  UPDATE public.sofia_diagnostics SET lease_token=token, lease_until=now()+interval '5 minutes' WHERE session_id=p_session;
  RETURN jsonb_build_object('state',d.state,'token',token);
END $$;
CREATE FUNCTION public.sofia_commit(p_session uuid, p_user uuid, p_project uuid, p_token uuid, p_state jsonb, p_message text, p_reply text, p_trilha text DEFAULT NULL, p_summary text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  PERFORM 1 FROM public.sofia_diagnostics WHERE session_id=p_session AND user_id=p_user AND project_id=p_project AND lease_token=p_token FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Rodada expirada'; END IF;
  IF p_trilha IS NOT NULL AND p_trilha NOT IN ('pp','af','ugc','dk') THEN RAISE EXCEPTION 'Trilha não disponível'; END IF;
  INSERT INTO public.messages(session_id,role,content) VALUES(p_session,'user',p_message);
  INSERT INTO public.messages(session_id,role,content,created_at) VALUES(p_session,'assistant',p_reply,clock_timestamp());
  UPDATE public.sofia_diagnostics SET state=p_state, trilha=p_state->>'trilha', segunda=p_state->>'segunda', summary=coalesce(p_summary,summary), confirmed_at=CASE WHEN p_trilha IS NOT NULL THEN now() ELSE confirmed_at END, updated_at=now(), lease_token=NULL, lease_until=NULL WHERE session_id=p_session;
  IF p_trilha IS NOT NULL THEN UPDATE public.projects SET trilha=p_trilha WHERE id=p_project AND user_id=p_user; END IF;
END $$;
REVOKE ALL ON FUNCTION public.sofia_begin(uuid,uuid,uuid), public.sofia_commit(uuid,uuid,uuid,uuid,jsonb,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sofia_begin(uuid,uuid,uuid), public.sofia_commit(uuid,uuid,uuid,uuid,jsonb,text,text,text,text) TO service_role;