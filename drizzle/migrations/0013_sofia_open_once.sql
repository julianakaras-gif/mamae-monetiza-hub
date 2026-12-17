CREATE FUNCTION public.sofia_open(p_project uuid, p_user uuid, p_opening text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE sid uuid;
BEGIN
  PERFORM 1 FROM public.projects WHERE id=p_project AND user_id=p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Projeto inválido'; END IF;
  SELECT session_id INTO sid FROM public.sofia_diagnostics WHERE project_id=p_project AND user_id=p_user ORDER BY created_at DESC LIMIT 1;
  IF sid IS NULL THEN
    INSERT INTO public.agent_sessions(user_id,project_id,agent_id) VALUES(p_user,p_project,'sofia') RETURNING id INTO sid;
    INSERT INTO public.sofia_diagnostics(session_id,user_id,project_id,state) VALUES(sid,p_user,p_project,'{"v":2,"fase":"abertura","respostas":{},"ajuda":{},"parcial":{}}'::jsonb);
    INSERT INTO public.messages(session_id,role,content) VALUES(sid,'assistant',p_opening);
  END IF;
  RETURN sid;
END $$;
REVOKE ALL ON FUNCTION public.sofia_open(uuid,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sofia_open(uuid,uuid,text) TO service_role;