"""Synthetic web-assistant plans, app reads and exactly-once execution. No live work."""
import ast
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import threading
import time
import unittest
import urllib
import urllib.parse
import urllib.request
from unittest.mock import MagicMock,patch

ROOT=Path(__file__).resolve().parents[1]
SOURCE=Path(os.environ.get('PRODUCTION_TEST_SOURCE',ROOT/'simple_ui'))
sys.path.insert(0,str(SOURCE))
import production_assistant as P
from bulk_progress import BulkProgress
from production_chat import ProductionChat
from story import StoryProjects
from story_workflow import validate_continuation_prompt


def control(ref='main:1',value='Original synthetic action.',type='textarea',**extra):
    return dict(ref=ref,id='summary',type=type,value=value,label='Synthetic field',page='main',disabled=False,readonly=False,**extra)


def action(kind='set',**extra):
    return {**dict(kind=kind,target='main:1',before='Original',value='Revised',path='',args='{}',label='합성 문구 수정'),**extra}


def plan(actions=None,reads=None,intent='execute'):
    return dict(reply='합성 테스트 답변',intent=intent,reads=reads or [],actions=actions or [])


class PlannerTests(unittest.TestCase):
    def test_home_analysis_never_executes_model_edits(self):
        for message in ("현재 프롬프트 분석해줘","현재프롭프트 분석해줘","프롬프트 검토해 줄래?"):
            self.assertTrue(P.home_prompt_analysis(message))
        for message in ("프롬프트 분석하고 수정해줘","대기열 상태 분석해줘","프롬프트 적용해줘"):
            self.assertFalse(P.home_prompt_analysis(message))
        req={**self.request,"message":"현재 프롬프트 분석해줘","provider":"deepseek"}
        self.helper.deepseek.complete.side_effect=[plan([action()]),{"reply":"분석 결과입니다."}]
        self.manager.queue_snapshot=MagicMock(side_effect=AssertionError("no queue access"))
        self.manager._run(req,"synthetic",self.helper.cancel_event)
        result=self.helper.job["production"]
        self.assertEqual(result["reply"],"분석 결과입니다.")
        self.assertEqual(result["intent"],"explain")
        self.assertFalse(result["actions"] or result["auto_prompt"] or result["auto_eligible"])
        self.assertTrue(self.helper.deepseek.complete.call_args.kwargs["analysis_only"])
        self.read.assert_not_called()
        self.writer.assert_not_called()

    def test_deepseek_normalizes_types_but_keeps_original_guards(self):
        req={"controls":[control(),control("main:2","4","number"),control("main:3","false","checkbox")],
             "message":"Synthetic"}
        compact=plan([{"kind":"set","target":"main:1","before":"Original","value":"New","args":{}},
                      {"kind":"set","target":"main:2","before":4,"value":6},
                      {"kind":"replace","target":"main:3","value":True}])
        with self.assertRaisesRegex(ValueError,"변경안 형식"):P.validate_plan(compact,req)
        clean=P.normalize_home_plan(compact,req)
        result=P.validate_plan(clean,req)
        self.assertEqual([a["value"] for a in result["actions"]],["New","6","true"])
        self.assertTrue(all(set(a)==set(P.ACTION_SCHEMA["required"]) for a in result["actions"]))
        for key in ("kind","target","before","value"):
            bad={k:v for k,v in compact["actions"][0].items() if k!=key}
            with self.assertRaises(P.HomePlanFormatError):P.normalize_home_plan(plan([bad]),req)
        with self.assertRaises(P.InvalidEdit):
            P.validate_plan(P.normalize_home_plan(plan([{**compact["actions"][0],"before":"wrong"}]),req),req)
        with self.assertRaises(P.UnavailableTarget):
            P.validate_plan(P.normalize_home_plan(plan([{**compact["actions"][0],"target":"main:100"}]),req),req)
        with self.assertRaises(P.HomePlanFormatError):
            P.normalize_home_plan(plan([{"kind":"api","path":"/api/generate"}]),req)
        with self.assertRaises(ValueError):
            P.validate_plan(P.normalize_home_plan(plan([{"kind":"api","path":"/not-allowed","args":{}}]),req),req)
        read=P.normalize_home_plan(plan(reads=[{"path":"queue","args":{"limit":2}}]),req)
        self.assertEqual(P.json_args(P.validate_plan(read,req)["reads"][0]["args"]),{"limit":2})

    def story_review(self,decision="accept",issues=None,question=""):
        return {"decision":decision,"intent_summary":"블록을 밀어 책상 가장자리에서 멈추는 영상",
                "issues":issues or [],"question":question}

    def story_request(self,message="총 10초 분량으로 전체 시나리오 작성해줘",active=True):
        return P.validate_input({"message":message,"controls":[{**control(ref="story:1"),"id":"scenario0","page":"story"}],
            "contexts":[{"page":"story","mode":"story","active_tab":active,"project_id":"a"*32,"revision":7}]})

    def story_draft(self):
        clips=[{"scenario":scenario,"duration":duration,"summary":summary,"sound":"Room tone.","music":"N/A",
            "shots":[{"time":0,"action":action_text}],"timing_reason":reason}
            for scenario,duration,summary,action_text,reason in (
                ("블록을 밀기 시작한다.",3,"The block starts sliding.",
                 "A hand touches the back face of the block and pushes forward. The block starts sliding without lifting off the table.",
                 "블록을 밀기 시작하는 짧은 동작입니다."),
                ("긴 책상을 지나 가장자리 부근에서 멈춘다.",7,"The block stops near the edge.",
                 "The already moving block slides along the tabletop in the same direction. It slows gradually, stays flat, and stops near its edge.",
                 "책상을 지나 감속하고 멈출 시간을 확보합니다."))]
        return {"intent":"execute","question":"","continuity_notes":"Use the same blue block.",
                "boundaries":["The block rests.","The block is moving.","The block stops."],"clips":clips}

    def test_incomplete_scenario_fields_are_repaired_before_one_reviewed_save(self):
        request=self.story_request()
        partial=plan(actions=[action(kind="replace",target="scenario0",value="한글 시나리오")])
        job=self.run_fake([partial,self.story_draft(),self.story_review()],request)
        self.assertEqual(job["state"],"done")
        self.assertEqual(self.helper.grok.complete.call_count,3)
        first_call=self.helper.grok.complete.call_args_list[0]
        self.assertEqual(first_call.args[2],P.STORY_DRAFT_SCHEMA)
        self.assertNotIn("actions",first_call.args[2]["properties"])
        self.assertNotIn("write_catalog",first_call.args[1])
        self.writer.assert_not_called()
        saved_plan=job["production"]
        self.assertIn("이해한 영상 의도",saved_plan["reply"])
        self.assertIn("10.12",saved_plan["reply"])
        self.assertIn("1편 3초",saved_plan["reply"])
        self.assertIn("2편 7초",saved_plan["reply"])
        self.assertIn("감속하고 멈출 시간",saved_plan["reply"])
        identity=saved_plan["plan_id"]
        claimed=self.manager.claim({"plan_id":identity,"index":0})["action"]
        args=json.loads(claimed["args"])
        self.assertEqual((args["id"],args["revision"]),("a"*32,7))
        args["definition"]={"title":"Synthetic","common":{"model":"unchanged","style":"fixed camera","loras":["test"]},
                            "clips":[{"seed":"123"}]}
        result=self.manager.execute_api({"plan_id":identity,"index":0,"args":args})
        self.assertTrue(result["ok"])
        _,written,_=self.writer.call_args.args
        self.assertNotIn("composition",written)
        self.assertEqual(written["definition"]["common"],{"model":"unchanged","style":"fixed camera","loras":["test"],"continuity_notes":"Use the same blue block."})
        self.assertEqual(written["definition"]["clips"][0]["seed"],"123")
        self.assertEqual(len(written["definition"]["clips"]),2)
        self.assertEqual([clip["duration"] for clip in written["definition"]["clips"]],[3,7])
        self.assertNotIn("timing_reasons",written["definition"])

    def test_incomplete_language_or_duration_is_rejected_without_partial_writes(self):
        for failure in ("language","draft","duration","reason","summary"):
            with self.subTest(failure=failure):
                candidate=self.story_draft()
                clip=candidate["clips"][0]
                if failure=="language":clip["shots"][0]["action"]="블록을 민다."
                elif failure=="draft":clip.pop("shots")
                elif failure=="duration":clip["duration"]=5
                elif failure=="summary":clip["shots"][0]["action"]="THE BLOCK STARTS SLIDING!"
                else:clip.pop("timing_reason")
                job=self.run_fake([candidate]*2,self.story_request())
                self.assertEqual(job["state"],"error")
                self.assertIn("저장하지 않았습니다",job["error"])
                if failure=="summary":self.assertIn("영문 동작이 요약을 반복",job["error"])
                self.writer.assert_not_called()

    def test_copy_only_and_individual_clip_requests_keep_the_normal_editor_path(self):
        self.assertIsNone(P.story_composition_context(self.story_request(active=False)))
        self.assertIsNone(P.story_composition_context(self.story_request("3번 편만 시나리오 고쳐줘")))
        self.assertIsNone(P.story_composition_context(self.story_request("한글 시나리오만 채워줘")))

    def test_background_story_context_is_a_valid_composition_target(self):
        raw=self.story_request(active=False)
        raw["contexts"][0]["requested_story"]=True
        request=P.validate_input(raw)
        job=self.run_fake([self.story_draft(),self.story_review()],request)
        self.assertEqual(job["state"],"done")
        self.assertEqual(self.helper.grok.complete.call_args.kwargs["timeout_cap_s"],600)
        self.assertEqual(json.loads(job["production"]["actions"][0]["args"])["id"],"a"*32)

    def test_story_discovered_after_first_model_reply_attaches_in_same_request(self):
        late_action=action(kind="api",path="/api/story/save",
                           args=json.dumps({"definition":"$current_story","composition":{}}))
        self.helper.grok.complete.side_effect=[plan(actions=[late_action]),self.story_draft(),self.story_review()]
        self.helper.job=None
        job=self.manager.start({"message":"아까 얘기한 내용으로 해줘","controls":[],"story_connector":True})
        deadline=time.monotonic()+2
        try:
            while self.helper.job.get("phase")!="connect_story" and time.monotonic()<deadline:
                time.sleep(.01)
            self.assertEqual(self.helper.job.get("phase"),"connect_story")
            snapshot=self.story_request(active=False)
            self.assertTrue(self.manager.attach_story({"id":job["id"],"controls":snapshot["controls"],"contexts":snapshot["contexts"]})["attached"])
            while self.helper.job.get("state")=="generating" and time.monotonic()<deadline:
                time.sleep(.01)
            final=self.helper.job
            self.assertEqual(final["state"],"done",final.get("error"))
            self.assertEqual(final["id"],job["id"])
            self.assertEqual(json.loads(final["production"]["actions"][0]["args"])["revision"],7)
            self.assertEqual(self.helper.grok.complete.call_args_list[1].args[2],P.STORY_DRAFT_SCHEMA)
            self.assertNotIn(job["id"],self.manager.story_connections)
            self.writer.assert_not_called()
        finally:
            self.helper.cancel_event.set()

    def test_story_compose_button_accepts_a_plain_brief_without_command_words(self):
        raw=self.story_request("30초. 블록을 책상 끝으로 옮긴 뒤 내려놓는다.")
        raw["contexts"][0]["compose_story"]=True
        self.assertIsNotNone(P.story_composition_context(P.validate_input(raw)))

    def test_late_story_request_uses_the_saved_target_if_the_browser_disconnects(self):
        identity="a"*32
        saved={"id":identity,"revision":3,"definition":{"title":"Synthetic","common":{"style":"Fixed camera."},
               "boundaries":["","",""],"clips":[{"seed":"11","scenario":"A retained synthetic scene."},{"seed":"22"}]}}
        self.manager.load_story=MagicMock(return_value=saved)
        self.writer.return_value=saved
        late=action(kind="api",target="",path="/api/story/save",
                    args=json.dumps({"definition":"$current_story","composition":{}}))
        self.helper.grok.complete.side_effect=[plan(actions=[late]),self.story_draft(),self.story_review()]
        self.helper.job=None
        job=self.manager.start({"message":"아까 얘기한 흐름으로 해줘","controls":[],"story_connector":True,"story_target":identity})
        deadline=time.monotonic()+2
        try:
            while self.helper.job.get("phase")!="connect_story" and time.monotonic()<deadline:time.sleep(.01)
            self.assertEqual(self.helper.job.get("phase"),"connect_story")
            self.manager.attach_story({"id":job["id"],"unavailable":True})
            while self.helper.job.get("state")=="generating" and time.monotonic()<deadline:time.sleep(.01)
            finished=self.helper.job
            self.assertEqual(finished["state"],"done",finished.get("error"))
            self.assertEqual(finished["production"]["actions"],[])
            self.manager.load_story.assert_called_once_with(identity)
            self.assertEqual(finished["story_result"]["id"],identity)
            _,written,_=self.writer.call_args.args
            self.assertEqual((written["id"],written["revision"]),(identity,3))
            self.assertEqual([clip["seed"] for clip in written["definition"]["clips"]],["11","22"])
            self.assertEqual(self.helper.grok.complete.call_args_list[1].args[1]["editor_text"]["style"],"Fixed camera.")
        finally:
            self.helper.cancel_event.set()

    def test_story_preserves_exact_user_requested_clip_durations(self):
        request=self.story_request("총 10초, 첫 편 3초, 둘째 편은 7초로 작성해줘.")
        incorrect=self.story_draft()
        incorrect["clips"][0]["duration"]=4
        incorrect["clips"][1]["duration"]=6
        final=self.run_fake([incorrect,self.story_draft(),self.story_review()],request)
        self.assertEqual(final["state"],"done",final.get("error"))
        self.assertEqual(self.helper.grok.complete.call_args_list[0].args[1]["required_requested_seconds_by_clip"],{1:3,2:7})
        repaired=json.loads(final["production"]["actions"][0]["args"])["composition"]
        self.assertEqual([item["duration"] for item in repaired["clips"]],[3,7])
        self.assertEqual(P.requested_clip_durations("1편에서 3초 동안 움직인다. 마지막 편은 2.5초로.",4),{4:2.5})

    def test_story_revision_preserves_manual_input_and_refreshes_the_actual_prompt(self):
        request=self.story_request("3번 말고 첫 편 동작을 고쳐줘")
        context=request["contexts"][0]
        _,composition=P.story_draft_plan(self.story_draft(),context,request["message"])
        saved={"title":"Synthetic","common":{"style":"Fixed camera.","keep":"Keep the original clothes."},
               "boundaries":composition["boundaries"],"clips":composition["clips"]}
        current=json.loads(json.dumps(saved))
        current["common"]["keep"]="Keep the original clothes and glasses."
        current["clips"][1]["draft"]["shots"][0][1]="A blue block gently stops near the edge."
        proposed=json.loads(json.dumps(saved))
        proposed["clips"][0]["scenario"]="블록을 손으로 들어 올린다."
        request["story_definition"]=current
        self.manager.load_story=MagicMock(return_value={"id":context["project_id"],"revision":7,"definition":saved})
        self.writer.return_value={"id":context["project_id"],"revision":8}
        change=plan(actions=[action(kind="api",target="",path="/api/story/save",args=json.dumps({
             "id":context["project_id"],"revision":7,"definition":proposed}))])
        motion={"clips":[{"index":0,"summary":"A hand lifts the block.","shots":[{"time":0,"action":"The fingers grasp the block and lift it straight up."}]}]}
        final=self.run_fake([change,motion],request)
        self.assertEqual(final["state"],"done",final.get("error"))
        self.assertEqual(final["production"]["actions"],[])
        self.assertEqual(self.helper.grok.complete.call_args.args[2],P.STORY_MOTION_SCHEMA)
        _,stored,_=self.writer.call_args.args
        definition=stored["definition"]
        self.assertEqual(definition["common"],current["common"])
        self.assertEqual(definition["clips"][1],current["clips"][1])
        final_prompt=P.compose_prompt(definition["common"],definition["clips"][0],0,definition["boundaries"])
        self.assertIn("lift it straight up",final_prompt)
        self.assertIn("clothes and glasses",final_prompt)
        self.assertNotIn("starts sliding without lifting",final_prompt)

    def test_independent_manual_and_grok_edits_to_one_field_are_preserved(self):
        self.assertEqual(P.retain_current_edits("Gray wall. Close camera.","Blue wall. Close camera.",
                                               "Gray wall. Far camera."),"Blue wall. Far camera.")
        with self.assertRaisesRegex(ValueError,"같은 문구"):
            P.retain_current_edits("Gray wall.","Blue wall.","Gold wall.")

    def test_mixed_generic_story_reply_recovers_in_the_same_request(self):
        request=self.story_request("아까 얘기한 흐름으로 해줘")
        request["story_definition"]={"title":"Synthetic","common":{"model":"preserved"},
                                     "boundaries":["","",""],"clips":[{"seed":"11"},{"seed":"22"}]}
        self.writer.return_value={"id":"a"*32,"revision":8}
        mixed=plan(actions=[
            action(kind="api",target="",path="/api/story/save",
                   args=json.dumps({"definition":"$current_story","composition":{}})),
            action(target="story:1",before="Original",value="Partial edit"),
        ])
        job=self.run_fake([mixed,self.story_draft(),self.story_review()],request)
        self.assertEqual(job["state"],"done",job.get("error"))
        self.assertEqual([call.args[2] for call in self.helper.grok.complete.call_args_list],
                         [P.SCHEMA,P.STORY_DRAFT_SCHEMA,P.STORY_REVIEW_SCHEMA])
        self.assertNotIn("write_catalog",self.helper.grok.complete.call_args_list[1].args[1])
        self.assertEqual(job["production"]["actions"],[])
        self.writer.assert_called_once()
        _,saved,_=self.writer.call_args.args
        self.assertEqual((saved["id"],saved["revision"]),("a"*32,7))
        self.assertEqual([c["seed"] for c in saved["definition"]["clips"]],["11","22"])

    def test_generic_story_review_revisions_use_the_dedicated_composer(self):
        request=self.story_request("아까 얘기한 흐름으로 해줘")
        _,composition=P.story_draft_plan(self.story_draft(),request["contexts"][0],request["message"])
        generic=plan(actions=[action(kind="api",target="",path="/api/story/save",
                                     args=json.dumps({"definition":"$current_story","composition":composition}))])
        first_review=self.story_review("revise",["2편의 마지막 상태를 다시 반영"])
        job=self.run_fake([generic,first_review,self.story_draft(),self.story_review()],request)
        self.assertEqual(job["state"],"done",job.get("error"))
        self.assertEqual(self.helper.grok.complete.call_args_list[2].args[2],P.STORY_DRAFT_SCHEMA)
        self.assertIn("story_review_feedback",self.helper.grok.complete.call_args_list[2].args[1])

    def test_story_composition_saves_on_the_server_and_survives_chat_reload(self):
        with tempfile.TemporaryDirectory() as directory:
            projects=StoryProjects(Path(directory)/"projects",Path(directory)/"output",None,None,None,None,None)
            baseline={"title":"Synthetic project","common":{"model":"synthetic-model","style":"Fixed camera."},
                      "boundaries":["","",""],"clips":[{"seed":"123","duration":3},{"seed":"456","duration":7}]}
            original=projects.save({"definition":baseline})
            raw=self.story_request()
            raw["contexts"][0].update(project_id=original["id"],revision=original["revision"],compose_story=True)
            raw["story_definition"]=baseline
            request=P.validate_input(raw)
            self.assertNotIn("story_definition",P.model_request(request))
            self.writer.side_effect=lambda path,args,queue: projects.save(args)
            path=Path(directory)/"chat.json"
            self.manager.chat=ProductionChat(path)
            self.manager.chat.begin(0,"synthetic",request["message"])
            self.manager.shared_jobs.add("synthetic")

            # The dedicated write command owns the save decision, even if Grok
            # calls its completed draft a proposal.
            final=self.run_fake([{**self.story_draft(),"intent":"propose"},self.story_review()],request)
            self.assertEqual(final["state"],"done",final.get("error"))
            self.assertEqual(final["production"]["actions"],[])
            self.assertIn("프로젝트에 저장",final["production"]["reply"])
            self.writer.assert_called_once()
            stored=projects.get(original["id"])
            self.assertEqual(stored["revision"],original["revision"]+1)
            self.assertEqual(stored["definition"]["common"]["model"],"synthetic-model")
            self.assertEqual(stored["definition"]["common"]["style"],"Fixed camera.")
            self.assertEqual([clip["seed"] for clip in stored["definition"]["clips"]],["123","456"])
            self.assertIn("The block starts sliding",stored["definition"]["clips"][0]["draft"]["f"]["summary"])
            last_reply=ProductionChat(path).snapshot()["messages"][-1]
            self.assertEqual(last_reply["story_project"],original["id"])
            self.assertNotIn("definition",last_reply)

            stale=self.run_fake([self.story_draft(),self.story_review()],request)
            self.assertEqual(stale["state"],"error")
            self.assertIn("다른 기기에서 내용이 바뀌었습니다",stale["error"])
            self.assertEqual(projects.get(original["id"])["revision"],stored["revision"])

    def test_story_review_only_keeps_a_proposal_with_no_save(self):
        request=self.story_request()
        request["story_definition"]={"title":"","common":{},"boundaries":["","",""],"clips":[{},{}]}
        draft={**self.story_draft(),"intent":"propose"}
        final=self.run_fake([draft,self.story_review()],P.validate_input(request))
        self.assertEqual(final["state"],"done")
        self.assertEqual(len(final["production"]["actions"]),1)
        self.writer.assert_not_called()

    def test_ui_restart_handoff_keeps_the_reviewed_story_claim_without_applying_it(self):
        with tempfile.TemporaryDirectory() as directory:
            chat=ProductionChat(Path(directory)/"chat.json")
            request=self.story_request()
            chat.begin(0,"synthetic",request["message"])
            self.manager.chat=chat
            self.manager.shared_jobs.add("synthetic")
            result=self.run_fake([self.story_draft(),self.story_review()],request)
            saved={"plan":result["production"],"message":result["chat_message_id"],
                   "turn":"synthetic","created":time.time()}
            restarted=P.ProductionAssistant(self.helper,self.read,lambda:{},self.item,write_api=self.writer,chat=chat)
            self.assertTrue(restarted.restore_story_proposal(saved))
            self.writer.assert_not_called()
            identity=saved["plan"]["plan_id"]
            self.assertEqual(restarted.claim({"plan_id":identity,"index":0})["action"]["path"],"/api/story/save")
            self.assertFalse(restarted.restore_story_proposal(saved))

    def test_story_detail_request_checks_complete_english_drafts(self):
        request=self.story_request("시나리오에 맞춰 프롬프트 디테일을 늘려줘")
        self.assertIsNotNone(P.story_composition_context(request))
        partial=plan(actions=[action(kind="replace",target="scenario0",value="수정된 한글 시나리오")])
        job=self.run_fake([partial,self.story_draft(),self.story_review()],request)
        self.assertEqual(job["state"],"done")
        self.assertEqual(job["production"]["actions"][0]["path"],"/api/story/save")
        self.assertIn("observable execution",self.helper.grok.complete.call_args.args[0])

    def test_story_review_compares_english_actions_and_repairs_semantic_drift(self):
        req=self.story_request("총 10초 분량으로 시나리오를 써줘. 블록은 책상 가장자리에서 멈춰야 해.")
        req["conversation"]=[{"role":"user","text":"파란 블록을 밀어줘."}]
        req["controls"].append({**control(ref="main:4",value="UNRELATED_MAIN_SENTINEL"),"id":"final"})
        wrong=self.story_draft()
        wrong["clips"][1]["shots"][0]["action"]="The block falls off the table."
        job=self.run_fake([wrong,self.story_review("revise",["2편 영어 동작을 가장자리에 멈추도록 수정"]),
                           self.story_draft(),self.story_review()],req)
        self.assertEqual(job["state"],"done")
        self.assertEqual(self.helper.grok.complete.call_count,4)
        first_review=self.helper.grok.complete.call_args_list[1]
        self.assertEqual(first_review.args[2],P.STORY_REVIEW_SCHEMA)
        self.assertIn("가장자리에서 멈춰야",first_review.args[1]["latest_request"])
        self.assertIn("falls off",json.dumps(first_review.args[1]["draft"]))
        self.assertIn("파란 블록을 밀어줘.",first_review.args[1]["earlier_user_messages"])
        self.assertNotIn("UNRELATED_MAIN_SENTINEL",json.dumps(first_review.args[1]))
        final=json.loads(job["production"]["actions"][0]["args"])["composition"]
        self.assertIn("stops near its edge",final["clips"][1]["draft"]["shots"][0][1])
        self.writer.assert_not_called()

    def test_unresolved_story_mismatch_or_true_ambiguity_has_no_executable_plan(self):
        candidate=self.story_draft()
        review=self.story_review("revise",["2편의 마지막 행동이 요청과 다릅니다."])
        for responses,expected in (
            ([candidate,review,candidate,review],"마지막 행동"),
            ([candidate,self.story_review("clarify",question="마지막에 블록을 어디에 두면 될까요?")],"어디에 두면")):
            with self.subTest(expected=expected):
                job=self.run_fake(responses,self.story_request())
                self.assertEqual(job["state"],"done")
                self.assertEqual(job["production"]["actions"],[])
                self.assertFalse(job["production"]["auto_eligible"])
                self.assertIn(expected,job["production"]["reply"])
                self.writer.assert_not_called()

    def test_story_context_and_structured_save_are_available_to_grok(self):
        context={'page':'story','mode':'story','project_id':'a'*32,'revision':7,'clip_count':6,
            'durations':[1,2.5,5,8,10,15],'unsaved_files':True}
        request=P.validate_input({'message':'6편으로 구성해줘','controls':[],'contexts':[context]})
        self.assertEqual(P.model_request(request)['contexts'][0]['durations'],context['durations'])
        self.assertEqual(request['contexts'][0]['revision'],7)
        self.assertTrue(request['contexts'][0]['unsaved_files'])
        self.assertAlmostEqual(request['contexts'][0]['visible_durations'][-1],357/24)
        self.assertAlmostEqual(request['contexts'][0]['action_limits'][0],1)
        spoofed=P.validate_input({'message':'시간 검토','controls':[],'contexts':[{**context,'visible_durations':[99]*6,'action_limits':[99]*6}]})
        self.assertEqual(spoofed['contexts'][0]['action_limits'],request['contexts'][0]['action_limits'])
        invalid=P.validate_input({'message':'길이 고쳐줘','controls':[],'contexts':[{**context,'durations':[float('nan')]*6}]})
        self.assertNotIn('durations',invalid['contexts'][0])
        save=action(kind='api',target='',path='/api/story/save',args=json.dumps({'id':'a'*32,'revision':7,'definition':'$current_story'}))
        self.assertEqual(P.validate_plan(plan(actions=[save]),request)['actions'][0]['path'],'/api/story/save')

    def setUp(self):
        self.request=P.validate_input({'message':'문구를 바꿔줘','controls':[control()]})
        self.helper=MagicMock();self.helper.lock=threading.Lock();self.helper.cancel_event=threading.Event()
        self.helper.job={'id':'synthetic','state':'starting'}
        self.read=MagicMock(return_value={'items':[]});self.item=MagicMock(return_value={'id':'b','prompt':'Native synthetic prompt.','prompt_hash':'abc'})
        self.writer=MagicMock(return_value={'ok':True})
        self.manager=P.ProductionAssistant(self.helper,self.read,lambda:{'items':[{'id':'b','state':'queued','position':2}]},self.item,write_api=self.writer)

    def run_fake(self,answers,request=None):
        self.helper.grok.complete.side_effect=answers
        self.manager._run(request or self.request,'synthetic',self.helper.cancel_event)
        return self.helper.job

    def research_reply(self):
        return {'summary':'Synthetic official evidence.','sources':[{'title':'Synthetic official docs','url':'https://docs.python.org/3/','note':'Synthetic supporting note.'}]}

    def test_requested_research_uses_only_generic_query_and_keeps_app_context_out(self):
        request=P.validate_input({'message':'외부 레퍼런스 찾아서 보완해줘','controls':[control(value='PRIVATE_WORK_CONTENT_NOT_FOR_SEARCH_ENGINE')],
            'conversation':[{'role':'user','text':'PRIVATE_PAST_CONVERSATION'}]})
        result=self.run_fake([plan(reads=[{'path':'web_search','args':json.dumps({'query':'MiniMax H3 official reference image workflow'})}]),
            self.research_reply(),plan(intent='propose')],request)
        self.assertEqual(result['state'],'done');self.assertEqual(self.helper.grok.complete.call_count,3)
        call=self.helper.grok.complete.call_args_list[1]
        self.assertEqual(call.args[1],{'query':'MiniMax H3 official reference image workflow'})
        self.assertTrue(call.kwargs['web_search']);self.assertNotIn('PRIVATE',json.dumps(call.args[1]))
        self.assertEqual(call.args[2],P.WEB_RESEARCH_SCHEMA);self.read.assert_not_called();self.writer.assert_not_called()
        self.assertEqual(self.helper.grok.complete.call_args_list[-1].args[1]['read_results'][0]['result']['sources'][0]['url'],'https://docs.python.org/3/')

    def test_duplicate_research_reads_are_cached_and_never_replay_writes(self):
        read={'path':'web_search','args':'{"query":"Python official documentation"}'}
        result=self.run_fake([plan(reads=[read]),self.research_reply(),plan(reads=[read]),plan(intent='explain')])
        self.assertEqual(result['state'],'done');self.assertEqual(self.helper.grok.complete.call_count,4)
        self.assertEqual(sum(call.kwargs.get('web_search',False) for call in self.helper.grok.complete.call_args_list),1)
        self.writer.assert_not_called()

    def test_search_query_rejects_private_form_excerpt_and_local_file_paths_before_network(self):
        private='PRIVATE_SYNTHETIC_FORM_CONTENT_NOT_FOR_WEB_SEARCH'
        request=P.validate_input({'message':'외부 레퍼런스 조회','controls':[control(value=private)]})
        for query in (private,'file:///C:/private/photo.png','C:/private/photo.png','data:image/png;base64,PRIVATE'):
            with self.assertRaises(ValueError):self.manager.research({'query':query},request,threading.Event(),50,None)
        self.helper.grok.complete.assert_not_called()
        self.assertEqual(P.research_query({'query':'DaSiWa face reference identity consistency'},request),'DaSiWa face reference identity consistency')

    def test_failed_research_returns_read_failure_and_does_not_execute_any_action(self):
        read={'path':'web_search','args':'{"query":"Python official documentation"}'}
        result=self.run_fake([plan(reads=[read]),ValueError('Synthetic research unavailable'),plan(intent='explain')])
        self.assertEqual(result['state'],'done')
        self.assertIn('error',self.helper.grok.complete.call_args_list[-1].args[1]['read_results'][0]['result'])
        self.writer.assert_not_called()

    def test_input_and_read_scrubbing_never_forward_media_or_unknown_properties(self):
        clean=P.validate_input({'message':'Explain','controls':[control()], 'images':['PRIVATE_PHOTO'],'tokens':'PRIVATE_TOKEN'})
        self.assertNotIn('PRIVATE',json.dumps(clean))
        value=P.scrub({'prompt':'A synthetic block.','ui':{'f':{'summary':'Keep this text.'}},'images':['PRIVATE_PHOTO'],'source_images':['PRIVATE_ORIGINAL'],'video':{'filename':'PRIVATE_RESULT'},'nested':{'any':'data:image/png;base64,PRIVATE'}})
        self.assertEqual(value['prompt'],'A synthetic block.');self.assertNotIn('PRIVATE',json.dumps(value))
        for body in ({'message':'','controls':[]},{'message':'x','controls':[control(),control()]},{'message':'x','controls':[control(type='password')]}):
            with self.assertRaises(ValueError):P.validate_input(body)

    def test_plan_rejects_invented_controls_ambiguous_edits_readonly_and_unknown_urls(self):
        cases=[action(target='main:99'),action(before=''),action(kind='api',path='https://outside.invalid'),action(kind='api',path='/api/cancel?url=outside')]
        for item in cases:
            with self.assertRaises(ValueError):P.validate_plan(plan([item]),self.request)
        request=P.validate_input({'message':'Synthetic','controls':[control(value='same same')]})
        with self.assertRaises(ValueError):P.validate_plan(plan([action(before='same')]),request)
        request=P.validate_input({'message':'Synthetic','controls':[dict(control(),readonly=True)]})
        with self.assertRaises(ValueError):P.validate_plan(plan([action()]),request)

    def test_hidden_writable_inputs_and_unique_dom_ids_remain_addressable(self):
        request=P.validate_input({'message':'수정해줘','controls':[{**control(),'hidden':True}]})
        original=action(target='summary')
        result=P.validate_plan(plan([original]),request)
        self.assertEqual(result['actions'][0]['target'],'main:1');self.assertEqual(original['target'],'summary')
        for flags in ({'disabled':True},{'readonly':True}):
            request=P.validate_input({'message':'수정해줘','controls':[{**control(),**flags}]})
            with self.assertRaises(P.UnavailableTarget):P.validate_plan(plan([action()]),request)
        request=P.validate_input({'message':'수정해줘','controls':[control(),control(ref='main:2')]})
        with self.assertRaises(P.UnavailableTarget):P.validate_plan(plan([action(target='summary')]),request)

    def test_whole_field_replace_captures_original_and_repeated_edits_use_fresh_values(self):
        original='  Long synthetic scene.\nSecond line.  '
        for revised in ('First revision.','Second revision.','Third revision.'):
            request=P.validate_input({'message':'수정 후 전체 반영','controls':[control(value=original)]})
            source=action(kind='replace',before='',value=revised)
            validated=P.validate_plan(plan([source]),request)['actions'][0]
            self.assertEqual(validated['kind'],'set');self.assertEqual(validated['before'],original)
            self.assertEqual(P.replacement(original,validated['before'],validated['value']),revised)
            self.assertEqual(source['kind'],'replace');original=revised

    def test_clear_all_scene_actions_without_a_model_call(self):
        controls = [control(), dict(control(ref="main:2"),id="shot-1-action"),
                    dict(control(ref="main:3"),id="shot-2-action"),
                    dict(control(ref="main:4"),id="style")]
        request=P.validate_input({"message":"장면별 동작을 전부 비워줘","controls":controls,
                                  "contexts":[{"page":"main","active_tab":True,"action_mode":"timeline"}]})
        result=self.run_fake([],request)["production"]
        self.helper.grok.complete.assert_not_called()
        self.assertTrue(result["auto_prompt"])
        self.assertEqual([(a["target"],a["value"]) for a in result["actions"]],[("main:2",""),("main:3","")])

    def test_main_guide_distinguishes_reference_and_later_state(self):
        controls=[dict(control(),id="actionText"),dict(control(ref="main:2",value="Original frame color."),id="keep")]
        request=P.validate_input({"message":"컵을 들고 이후 끝까지 유지하도록 바꿔줘","controls":controls,
            "contexts":[{"page":"main","active_tab":True,"action_mode":"single","final_mode":"automatic"}]})
        edit=action(kind="replace",before="",value="Pick up the cup and hold it through the last frame.")
        result=self.run_fake([plan([edit])],request)["production"]
        guide=self.helper.grok.complete.call_args.args[0]
        for rule in ("original reference attributes", "triggering event", "retention_analysis", "detailed_description"):
            self.assertIn(rule,guide)
        self.assertEqual([a["target"] for a in result["actions"]],["main:1"])

    def test_added_motion_targets_one_passage_and_preserves_next_beat(self):
        original="Lift the cup with the right hand.\n\n[2.5s] Hold the cup still."
        request=P.validate_input({"message":"컵을 들면서 가볍게 끄덕이는 동작만 넣어줘",
            "controls":[dict(control(value=original),id="actionText")],
            "contexts":[{"page":"main","active_tab":True,"action_mode":"single","final_mode":"automatic"}]})
        edit=action(before="right hand.",value="right hand. Nod briefly during the lift.")
        result=self.run_fake([plan([edit])],request)["production"]
        guide=self.helper.grok.complete.call_args.args[0]
        for system in (guide,P.STORY_MOTION_SYSTEM,P.STORY_DRAFT_SYSTEM):
            self.assertIn("occupied hands",system)
            self.assertIn("simplifying its preparation or extent first",system)
        self.assertEqual(len(result["actions"]),1)
        patch=result["actions"][0]
        self.assertEqual(P.replacement(original,patch["before"],patch["value"]),
            "Lift the cup with the right hand. Nod briefly during the lift.\n\n[2.5s] Hold the cup still.")

    def test_conflicting_addition_can_leave_original_untouched_on_retry(self):
        request=P.validate_input({"message":"동작에 같은 손으로 손 흔들기도 넣어줘",
            "controls":[dict(control(value="Hold a cup in the right hand throughout."),id="actionText")]})
        answer=dict(plan(intent="explain"),reply="오른손은 컵을 쥐고 있어요. 왼손을 쓸 수 있어요.")
        instructions=[]
        def respond(system,content,*args,**kwargs):
            # The planner clears transient feedback after validating the response.
            instructions.append(content.get("action_feedback",{}).get("instruction",""))
            return answer
        result=self.run_fake(respond,request)["production"]
        self.assertEqual(result["actions"],[])
        self.assertEqual(result["reply"],answer["reply"])
        self.assertEqual(len(instructions),2)
        self.assertIn("motion addition",instructions[1])

    def test_unified_clear_preserves_shared_fields_and_audio(self):
        controls=[dict(control(),id="actionText"),dict(control(ref="main:2"),id="sound"),dict(control(ref="main:3"),id="style")]
        request=P.validate_input({"message":"영상 프롬프트를 비워줘","controls":controls})
        self.assertEqual([a["target"] for a in P.clear_prompt_plan(request)["actions"]],["main:1"])

    def test_new_copied_paragraph_is_repaired_before_any_edit(self):
        shared="A stable camera remains at the same height."
        controls=[dict(control(),id="actionText"),dict(control(ref="main:2",value=shared),id="style")]
        request=P.validate_input({"message":"영상 프롬프트를 고쳐줘","controls":controls,
            "contexts":[{"page":"main","active_tab":True,"action_mode":"single","final_mode":"automatic"}]})
        repeated=action(kind="replace",before="",value=shared+"\n\nA block stops.")
        unique=action(kind="replace",before="",value="A block stops.")
        job=self.run_fake([plan([repeated]),plan([unique])],request)
        self.assertEqual(job["production"]["actions"][0]["value"],"A block stops.")
        self.assertEqual(self.helper.grok.complete.call_count,2)
        request["message"]="카메라 지시를 반복해서 넣어줘"
        self.assertEqual(P.validate_plan(plan([repeated]),request)["actions"][0]["value"],repeated["value"])

    def test_clear_follow_up_uses_previous_named_field(self):
        controls=[control(),dict(control(ref="main:2"),id="actionText"),dict(control(ref="main:3"),id="style")]
        request=P.validate_input({"message":"아예 초기화해줘","controls":controls,
                                  "conversation":[{"role":"user","text":"동작을 천천히 바꿔줘"}]})
        result=self.run_fake([],request)["production"]
        self.assertEqual([a["target"] for a in result["actions"]],["main:2"])
        self.helper.grok.complete.assert_not_called()

    def test_direct_edit_repairs_missing_or_noop_action(self):
        repair=action(kind="replace",before="",value="New synthetic text.")
        result=self.run_fake([plan([action(before="Original",value="Original")]),plan([repair],intent="propose")])["production"]
        self.assertTrue(result["auto_prompt"])
        self.assertEqual(result["actions"][0]["value"],repair["value"])
        self.assertEqual(self.helper.grok.complete.call_count,2)

    def test_explicit_review_never_auto_applies_prompt_proposals(self):
        request=P.validate_input({"message":"동작 수정은 하지 마","controls":[control()]})
        result=self.run_fake([plan([action()],intent="propose")],request)["production"]
        self.assertFalse(result["auto_prompt"])

    def test_failed_exact_edit_replans_as_whole_replacement_without_writes(self):
        job=self.run_fake([plan([action(before='wrong original')]),plan([action(kind='replace',before='',value='New synthetic action.')])])
        self.assertEqual(job['state'],'done');self.assertEqual(self.helper.grok.complete.call_count,2)
        self.assertEqual(job['production']['actions'][0]['before'],self.request['controls'][0]['value'])
        self.writer.assert_not_called()

    def test_stale_text_proposal_does_not_block_new_request_or_mix_final_with_shots(self):
        request=P.validate_input({'message':'다시 수정','controls':[control()], 'proposal':{'actions':[action(before='old original')]}})
        self.assertNotIn('pending_proposal',request)
        request=P.validate_input({'message':'수정','controls':[{**control(),'id':'final'},{**control(ref='main:2'),'id':'shot-1-action'}]})
        with self.assertRaises(P.InvalidEdit):P.validate_plan(plan([action(),action(target='main:2')]),request)

    def test_bad_target_is_replanned_as_an_api_without_any_write(self):
        bulk=action(kind='api',target='',before='',value='',path='/api/production-assistant/patch-queue',args='{"all_pending":true,"edits":[{"before":"slow","after":"fast"}]}')
        answers=iter([plan([action(target='old:99')]),plan([bulk])]);feedback=[]
        def answer(system,content,*args,**kwargs):
            feedback.append(json.loads(json.dumps(content.get('action_feedback'))))
            return next(answers)
        job=self.run_fake(answer)
        self.assertEqual(job['state'],'done');self.assertEqual(self.helper.grok.complete.call_count,2)
        self.assertIsNone(feedback[0]);self.assertEqual(feedback[1]['reason'],'missing');self.assertFalse(feedback[1]['executed'])
        self.assertEqual(job['production']['actions'][0]['path'],bulk['path']);self.writer.assert_not_called()

    def test_target_repair_is_bounded_and_timeouts_are_not_retried(self):
        job=self.run_fake([plan([action(target='old:99')]),plan([action(target='old:99')])])
        self.assertEqual(job['state'],'error');self.assertEqual(self.helper.grok.complete.call_count,2)
        self.assertNotIn('현재 화면에서 사용할 수 없는 대상',job['error']);self.writer.assert_not_called()
        self.helper.job={'id':'synthetic','state':'starting'};self.helper.grok.complete.reset_mock()
        job=self.run_fake([RuntimeError('Synthetic provider timeout')])
        self.assertEqual(job['state'],'error');self.assertEqual(self.helper.grok.complete.call_count,1)

    def test_stale_proposal_target_does_not_prevent_a_new_request(self):
        request=P.validate_input({'message':'다시 해줘','controls':[control()], 'proposal':{'actions':[action(target='old:99')]}})
        self.assertNotIn('pending_proposal',request)

    def test_hidden_buttons_need_a_known_reveal_path(self):
        click=action(kind='click',before='',value='')
        for revealable in (False,True):
            request=P.validate_input({'message':'실행해줘','controls':[{**control(type='button'),'hidden':True,'revealable':revealable}]})
            if revealable:self.assertEqual(P.validate_plan(plan([click]),request)['actions'],[click])
            else:
                with self.assertRaises(P.UnavailableTarget):P.validate_plan(plan([click]),request)

    def test_text_patches_preserve_unrelated_bytes_and_select_membership(self):
        text='  First action.\nSecond action.  '
        self.assertEqual(P.replacement(text,'Second','Slower second'),'  First action.\nSlower second action.  ')
        request=P.validate_input({'message':'Synthetic','controls':[control(value='a',type='select',options=[{'value':'a'},{'value':'b'}])]})
        P.validate_plan(plan([action(before='a',value='b')]),request)
        with self.assertRaises(ValueError):P.validate_plan(plan([action(before='a',value='c')]),request)

    def test_numeric_bounds_are_kept_without_common_field_keyword_gate(self):
        request=P.validate_input({'message':'길이를 바꿔줘','controls':[control(value='7',type='number',min='1',max='15')]})
        with self.assertRaises(ValueError):P.validate_plan(plan([action(before='7',value='0')]),request)
        for field in ('subject','style','keep','oneTake'):
            source={**control(value='Original'),'id':field}
            request=P.validate_input({'message':'응, 그렇게 해줘','controls':[source],
                'conversation':[{'role':'user','text':'이 칸의 합성 문구를 다듬어줘'},{'role':'assistant','text':'Revised로 바꾸겠습니다.'}],
                'proposal':{'actions':[action()]}})
            clean=P.validate_plan(plan([action()]),request)
            self.assertEqual(clean['actions'],[action()])
            self.assertEqual(source['value'],'Original','Validation never executes an edit')

    def test_retired_error_does_not_reenter_model_context_or_remove_user_text(self):
        error=P.LEGACY_COMMON_ERROR
        clean=P.validate_input({'message':'다시 고쳐줘','controls':[],
            'conversation':[{'role':'assistant','text':error},{'role':'user','text':error}],
            'contexts':[{'page':'main','statuses':[{'id':'status','text':error},{'id':'other','text':'Synthetic status'}]}]})
        self.assertEqual(clean['conversation'],[{'role':'user','text':error}])
        self.assertEqual(clean['contexts'][0]['statuses'],[{'id':'other','text':'Synthetic status'}])

    def test_targeted_read_precedes_plan_and_remembers_native_prompt_version(self):
        read={'path':'queue_item','args':'{"position":2}'}
        job=self.run_fake([plan(reads=[read],intent='explain'),plan(intent='explain')])
        self.assertEqual(job['state'],'done');self.item.assert_called_once()
        content=self.helper.grok.complete.call_args_list[-1].args[1]
        self.assertEqual(content['read_results'][0]['result']['prompt'],'Native synthetic prompt.')
        saved=self.manager.plans[job['production']['plan_id']]
        self.assertEqual(saved['queue']['prompt_hashes'],{'b':'abc'});self.writer.assert_not_called()

    def test_read_write_mix_and_explanation_cannot_execute_actions(self):
        job=self.run_fake([plan([action()],reads=[{'path':'queue','args':'{}'}])]);self.assertEqual(job['state'],'error')
        self.helper.job={'id':'synthetic','state':'starting'}
        job=self.run_fake([plan([action()],intent='explain')]);self.assertEqual(job['state'],'done')
        self.assertEqual(job['production']['intent'],'propose');self.assertFalse(job['production']['auto_eligible']);self.writer.assert_not_called()

    def test_auto_uses_semantic_intent_without_keyword_or_punctuation_gate(self):
        for message,intent,eligible in [('문구를 바꿔줘','execute',True),('가능하면 구성을 알아서 개선해줄 수 있어?','execute',True),('구성이 왜 이상한지 보고 고쳐줘','execute',True),('어떻게 바꾸면 좋을지 설명해줘','explain',False),('문구를 바꿔줘','propose',False)]:
            self.helper.job={'id':'synthetic','state':'starting'}
            request=P.validate_input({'message':message,'controls':[control()]})
            result=self.run_fake([plan([action()],intent=intent)],request)['production']
            self.assertEqual(result['auto_eligible'],eligible)

    def test_short_approval_and_advice_use_model_intent(self):
        for message in ('응','네!','좋아','OK'):
            for context,intent,expected in (([{'role':'assistant','text':'합성 변경안을 제안합니다.'}], 'execute',True),([{'role':'assistant','text':'합성 조언입니다.'}], 'propose',False)):
                self.helper.job={'id':'synthetic','state':'starting'}
                request=P.validate_input({'message':message,'controls':[control()], 'conversation':context})
                result=self.run_fake([plan([action()],intent=intent)],request)['production']
                self.assertEqual(result['auto_eligible'],expected)
                self.writer.assert_not_called()

    def test_complete_rewrite_is_allowed_and_bulk_scope_is_one_action(self):
        source={**control(value='Original wording. Original composition.'),'id':'style'}
        request=P.validate_input({'message':'알아서 전체적으로 다시 구성해줘','controls':[source]})
        rewritten=action(before=source['value'],value='Entirely new composition and wording.')
        clean=P.validate_plan(plan([rewritten]),request)
        self.assertEqual(P.replacement(source['value'],clean['actions'][0]['before'],clean['actions'][0]['value']),rewritten['value'])
        bulk=action(kind='api',target='',before='',value='',path='/api/production-assistant/patch-queue',args='{"all_pending":true,"edits":[{"before":"slow","after":"fast"}]}')
        self.helper.job={'id':'synthetic','state':'starting'}
        job=self.run_fake([plan([bulk])],request)
        self.assertEqual(len(job['production']['actions']),1);self.assertTrue(job['production']['auto_eligible']);self.writer.assert_not_called()

    def test_prior_unapplied_plan_is_context_not_an_automatic_write(self):
        request=P.validate_input({'message':'조금 더 느리게 다듬어줘','controls':[control()],'proposal':{'actions':[action()]}})
        self.assertEqual(request['pending_proposal']['actions'][0]['before'],'Original')
        self.run_fake([plan(intent='explain')],request);self.writer.assert_not_called()

    def test_claim_is_ordered_and_at_most_once(self):
        job=self.run_fake([plan([action(),dict(action(),before='Revised',value='Final')])])
        pid=job['production']['plan_id']
        with self.assertRaises(ValueError):self.manager.claim({'plan_id':pid,'index':1})
        self.assertIn('action',self.manager.claim({'plan_id':pid,'index':0}))
        self.assertTrue(self.manager.claim({'plan_id':pid,'index':0})['already_claimed'])
        self.manager.finish({'plan_id':pid,'index':0,'ok':False})
        with self.assertRaises(ValueError):self.manager.claim({'plan_id':pid,'index':1})

    def test_batch_claim_allows_prompt_edits_once_and_requires_one_receipt(self):
        controls=[control(),{**control(ref='main:2'),'id':'style'}]
        request=P.validate_input({'message':'내용과 카메라를 수정해줘','controls':controls})
        job=self.run_fake([plan([action(),action(target='main:2')])],request)
        pid=job['production']['plan_id']
        receipt={'plan_id':pid,'batch':True}
        self.assertEqual(len(self.manager.claim(receipt)['actions']),2)
        self.assertTrue(self.manager.claim(receipt)['already_claimed'])
        with self.assertRaises(ValueError):self.manager.finish({'plan_id':pid,'index':0,'ok':True})
        self.assertEqual(self.manager.finish({**receipt,'ok':True})['state'],'done')
        self.assertEqual(self.manager.finish({**receipt,'ok':False})['state'],'done')
        self.assertTrue(self.manager.claim({'plan_id':pid,'index':1})['already_claimed'])
        self.writer.assert_not_called()

    def test_batch_claim_rejects_plans_with_app_actions(self):
        save=action(kind='api',path='/api/settings/save',args='{"name":"Synthetic"}')
        job=self.run_fake([plan([action(),save])])
        pid=job['production']['plan_id']
        with self.assertRaises(ValueError):self.manager.claim({'plan_id':pid,'batch':True})
        self.assertIsNotNone(self.manager.claim({'plan_id':pid,'index':0}).get('action'))

    def test_api_execution_rejects_modified_arguments_and_does_not_retry(self):
        request_action=dict(action(),kind='api',path='/api/settings/rename',target='',before='',value='',args='{"name":"Old","new_name":"New"}')
        job=self.run_fake([plan([request_action])]);pid=job['production']['plan_id'];self.manager.claim({'plan_id':pid,'index':0})
        with self.assertRaises(ValueError):self.manager.execute_api({'plan_id':pid,'index':0,'args':{'name':'Other','new_name':'New'}})
        body={'plan_id':pid,'index':0,'args':{'name':'Old','new_name':'New'}}
        self.assertTrue(self.manager.execute_api(body)['ok']);self.assertTrue(self.manager.execute_api(body)['already_claimed']);self.writer.assert_called_once()

    def test_local_binding_payload_is_resolved_only_at_execution(self):
        request_action=dict(action(),kind='api',path='/api/settings/save',target='',before='',value='',args='{"name":"Synthetic","data":"$current_settings"}')
        job=self.run_fake([plan([request_action])]);pid=job['production']['plan_id'];self.manager.claim({'plan_id':pid,'index':0})
        payload={'name':'Synthetic','data':{'images':['LOCAL_ONLY_PHOTO'],'f':{'summary':'Synthetic'}}}
        self.assertTrue(self.manager.execute_api({'plan_id':pid,'index':0,'args':payload})['ok'])
        sent=json.dumps(self.helper.grok.complete.call_args.args[1]);self.assertNotIn('LOCAL_ONLY_PHOTO',sent)

    def test_api_unknown_outcome_and_cancellation_never_replay(self):
        request_action=dict(action(),kind='api',path='/api/cancel',target='',args='{"ids":["b"]}')
        job=self.run_fake([plan([request_action])]);pid=job['production']['plan_id'];self.manager.claim({'plan_id':pid,'index':0});self.writer.side_effect=OSError('lost response')
        body={'plan_id':pid,'index':0,'args':{'ids':['b']}}
        self.assertFalse(self.manager.execute_api(body)['ok']);self.assertTrue(self.manager.execute_api(body)['already_claimed']);self.writer.assert_called_once()
        self.helper.job={'id':'synthetic','state':'starting'};self.helper.cancel_event.set()
        before=self.helper.grok.complete.call_count;job=self.run_fake([]);self.assertEqual(job['state'],'cancelled');self.assertEqual(before,self.helper.grok.complete.call_count)

    def test_shared_helper_busy_is_respected(self):
        self.helper.job={'state':'reviewing'}
        with self.assertRaises(ValueError):self.manager.start({'message':'Synthetic','controls':[]})

    def test_quality_first_effort_is_validated_and_forwarded(self):
        self.assertEqual(self.request['effort'],'high')
        for effort in ('low','medium','high','xhigh'):
            self.helper.job={'id':'synthetic','state':'starting'}
            request=P.validate_input({'message':'Synthetic','controls':[],'effort':effort})
            self.run_fake([plan(intent='explain')],request)
            self.assertEqual(self.helper.grok.complete.call_args.kwargs['effort'],effort)
        with self.assertRaises(ValueError):P.validate_input({'message':'Synthetic','controls':[],'effort':'invented'})

    def test_grok_budget_and_numeric_progress_never_include_task_text(self):
        def answer(system,content,schema,cancel,**kwargs):
            self.assertLessEqual(kwargs['timeout_s'],900)
            kwargs['on_progress']({'cli_elapsed_s':181,'cli_limit_s':300,'cli_stage':'thinking','cli_signals':42,'thought':'PRIVATE'})
            return plan(intent='explain')
        self.helper.grok.complete.side_effect=answer
        self.manager._run(self.request,'synthetic',self.helper.cancel_event)
        self.assertEqual(self.helper.job['state'],'done');self.assertEqual(self.helper.job['cli_elapsed_s'],181);self.assertEqual(self.helper.job['cli_limit_s'],300)
        self.assertNotIn('PRIVATE',json.dumps(self.helper.job));self.assertEqual(self.helper.job['cli_stage'],'thinking')

    def test_total_request_deadline_stops_before_a_new_model_call(self):
        with patch.object(P.time,'monotonic',side_effect=[0,0,901]):
            self.manager._run(self.request,'synthetic',self.helper.cancel_event)
        self.assertEqual(self.helper.job['state'],'error');self.assertIn('900',self.helper.job['error']);self.helper.grok.complete.assert_not_called();self.writer.assert_not_called()

    def test_story_chat_uses_one_ten_minute_budget_across_model_calls(self):
        clock=[0]
        budgets=[]
        request=self.story_request("현재 구성 설명해줘")
        request["effort"]="medium"
        def answer(*args,**kwargs):
            budgets.append((kwargs["effort"],kwargs["timeout_s"],kwargs["timeout_cap_s"]))
            if len(budgets)==1:
                clock[0]=375
                return plan(reads=[{"path":"ui_controls","args":"{}"}])
            return plan(intent="explain")
        self.helper.grok.complete.side_effect=answer
        with patch.object(P.time,"monotonic",side_effect=lambda:clock[0]):
            self.manager._run(request,"synthetic",self.helper.cancel_event)
        self.assertEqual(budgets,[("medium",600,600),("medium",225,600)])
        self.assertEqual(self.helper.job["state"],"done")

    def test_large_queue_page_does_not_shorten_local_guards_or_target_access(self):
        rows=[{'id':f'synthetic-{n}','state':'queued','position':n,'pct':0} for n in range(1,1001)]
        snapshot={'items':rows,'pending_count':1000,'running_count':0,'other_count':2}
        self.manager.queue_snapshot=lambda:snapshot
        job=self.run_fake([plan(reads=[{'path':'queue_item','args':'{"position":990}'}],intent='explain'),plan(intent='explain')])
        self.assertEqual(job['state'],'done');self.item.assert_called_once_with({'position':990},snapshot)
        payload=self.helper.grok.complete.call_args.args[1]
        self.assertEqual(len(payload['queue']['items']),20);self.assertEqual(payload['queue']['total'],1000);self.assertTrue(payload['queue']['has_more'])
        self.assertEqual(len(self.manager.plans[job['production']['plan_id']]['queue']['items']),1000)
        self.assertLess(len(json.dumps(payload['queue'])),len(json.dumps(snapshot))//10)
        page=P.queue_page(snapshot,{'offset':980,'limit':20})
        self.assertEqual(page['items'][-1]['position'],1000);self.assertFalse(page['has_more'])
        for args in ({'offset':-1},{'limit':0},{'limit':101},{'offset':True}):
            with self.assertRaises(ValueError):P.queue_page(snapshot,args)

    def test_repeated_reads_are_reused_only_within_one_request(self):
        read={'path':'queue_item','args':'{"position":2}'}
        job=self.run_fake([plan(reads=[read],intent='explain'),plan(reads=[read],intent='explain'),plan(intent='explain')])
        self.assertEqual(job['state'],'done');self.item.assert_called_once()
        self.assertEqual(len(self.helper.grok.complete.call_args.args[1]['read_results']),1)
        self.helper.job={'id':'synthetic','state':'starting'}
        self.run_fake([plan(reads=[read],intent='explain'),plan(intent='explain')]);self.assertEqual(self.item.call_count,2)

    def test_identical_reads_with_reordered_args_stop_after_one_correction(self):
        def repeat(args):
            return plan(reads=[{"path":"queue","args":args}],intent="explain")
        first=repeat('{"limit":1,"offset":0}')
        other=repeat('{ "offset": 0, "limit": 1 }')
        job=self.run_fake([first,other,first,plan([action()])])
        self.assertEqual(job["state"],"error")
        self.assertIn("같은 조회",job["error"])
        self.assertEqual(self.helper.grok.complete.call_count,3)
        self.assertEqual(len(self.helper.grok.complete.call_args.args[1]["read_results"]),1)
        self.writer.assert_not_called()

    def test_cache_in_earlier_round_does_not_mask_expensive_continuation(self):
        for cached in (0,1,100,999):
            usage=P.PlannerUsage()
            usage.record({"input_tokens":500,"cached_tokens":499},None)
            usage.record({"input_tokens":1000,"cached_tokens":cached},None)
            self.assertEqual(usage.continuation_grew(500),cached<500)

    def test_model_view_preserves_text_true_flags_and_original_request(self):
        original=control(value='  Exact synthetic action.\n\n  ',hidden=False)
        request=P.validate_input({'message':'Synthetic','controls':[original,dict(control(ref='main:2'),readonly=True)]})
        compact=P.model_request(request)
        self.assertEqual(compact['controls'][0]['value'],original['value']);self.assertNotIn('disabled',compact['controls'][0])
        self.assertTrue(compact['controls'][1]['readonly']);self.assertIs(request['controls'][0]['disabled'],False)
        self.assertNotIn('effort',compact)

    def large_screen(self):
        controls=[{**control(ref=f'main:{n+1}',value=('Synthetic scene line.\n'*3000)+str(n)),'id':field} for n,field in enumerate(('subject','summary','actionText','style','keep','final'))]
        controls += [{**control(ref=f'main:{n+7}',value='',type='button'),'id':f'button-{n}'} for n in range(1100)]
        controls += [{**control(ref='story:1200',type='select',value='choice-0'),'id':'large-choice','page':'story','options':[{'value':f'choice-{n}','label':f'Synthetic choice {n} '+('X'*100)} for n in range(500)]}]
        return P.validate_input({'message':'동작만 수정하고 전체 반영해줘','controls':controls})

    def test_short_addition_is_small_and_reversible_without_sending_the_queue(self):
        controls=[dict(control(value="Current exact action."),id="actionText"),
                  dict(control("main:2","Do not repeat me."),id="final"),
                  dict(control("main:3","8",type="number"),id="duration")]
        controls.extend(dict(control(f"main:{i}","",type="button"),id=f"row{i}",label="Synthetic unused list item") for i in range(4,254))
        request=P.validate_input({"message":"끄덕임도 추가해줘","controls":controls,
            "contexts":[{"page":"main","active_tab":True,"final_mode":"automatic","statuses":[{"text":"UNRELATED_STATUS"}]}]})
        old="Prior reply.\n[이전 변경안 기록 · 입력에 반영됨]\n수정\n기존: "+"Z"*4000+"\n변경: "+"R"*3500
        request["conversation"]=[{"role":"assistant","text":old},{"role":"user","text":"Keep the pace."}]
        self.run_fake([plan(intent="explain")],request)
        payload=self.helper.grok.complete.call_args.args[1]
        self.assertNotIn("queue",payload)
        self.assertLess(P.payload_size(payload),P.payload_size(request)//2)
        serialized=json.dumps(payload)
        for text in ("UNRELATED_STATUS","Do not repeat me.","Synthetic unused list item","Z"*200):
            self.assertNotIn(text,serialized)
        for text in ("Current exact action.","Prior reply.","Keep the pace.","duration"):
            self.assertIn(text,serialized)
        self.assertEqual(P.ui_controls_page(request,{"history_turn":0})["turn"]["text"],old)
        with self.assertRaises(ValueError):P.ui_controls_page(request,{"history_turn":-1})
        request["message"]="이전 프롬프트로 원복해줘"
        self.assertEqual(P.model_request(request)["conversation"][0]["text"],old)
        request["message"]="수정하고 대기열 전체에 적용해줘"
        self.assertFalse(P.editor_request(request))
        request["message"]="최종 프롬프트를 확인해줘"
        self.assertIn("Do not repeat me.",json.dumps(P.model_request(request)))

    def test_keep_settings_clause_is_local_but_app_operations_remain_available(self):
        request=P.validate_input({"message":"모델 설정은 그대로 두고 동작만 바꿔줘",
            "controls":[dict(control(),id="actionText"),dict(control("main:2","8",type="number"),id="steps"),
                        dict(control("main:3","",type="button"),id="bulkEditAll")],
            "contexts":[{"page":"main","active_tab":True}]})
        self.assertTrue(P.editor_request(request))
        view=P.model_request(request)
        self.assertEqual(view["message"],request["message"])
        self.assertEqual({c["id"] for c in view["controls"]},{"steps","actionText"})
        for message in ("시드는 그대로 두고 동작 바꾼 뒤 대기열 전체에 적용해줘",
                        "설정은 그대로 두고 동작 수정 후 저장해줘","모델 설정 바꾸고 동작도 바꿔줘"):
            request["message"]=message
            self.assertFalse(P.editor_request(request))
            self.assertIn("bulkEditAll",str(P.model_request(request)))

    def test_unseen_target_cannot_be_cleared_or_clicked_from_earlier_context(self):
        request=P.validate_input({"message":"동작 확인해줘","controls":[control(),
            control("main:2","",type="button")]})
        for edit in (action(kind="replace",before="",value=""),
                     action(kind="click",target="main:2",before="",value="")):
            with self.assertRaises(P.InvalidEdit) as caught:
                P.validate_plan(plan([edit]),request,set())
            self.assertEqual(caught.exception.feedback["reason"],"read_full_input_with_ui_controls")
            self.assertTrue(P.validate_plan(plan([edit]),request,{edit["target"]})["actions"])

    def test_same_length_auto_final_change_invalidates_session_scope(self):
        def state(value):
            request=P.validate_input({"message":"동작 검토해줘","controls":[dict(control(),id="actionText"),
                dict(control("main:2",value),id="final")],
                "contexts":[{"page":"main","active_tab":True,"final_mode":"automatic"}]})
            view=P.model_request(request)
            return view,P.editor_scope(view,"high",request)
        a,b=state("Alpha"),state("Bravo")
        self.assertEqual(a[0],b[0])
        self.assertNotEqual(a[1],b[1])

    def test_editor_read_resumes_only_one_matching_turn_and_totals_metrics(self):
        sid="11111111-1111-4111-8111-111111111111"
        request=P.validate_input({"message":"동작만 고쳐줘","controls":[dict(control(),id="actionText"),
            dict(control("main:2","Synthetic assembled final."),id="final")],
            "contexts":[{"page":"main","active_tab":True,"final_mode":"automatic"}]})
        def respond(system,content,schema,cancel,**kwargs):
            resumed=kwargs.get("resume_id")
            kwargs["on_usage"]({"input_tokens":550 if resumed else 500,"output_tokens":40,"cached_tokens":120,
                "request_bytes":200,"resumed":bool(resumed)},sid)
            if not resumed:
                return plan(reads=[{"path":"ui_controls","args":'{"ids":["final"]}'}])
            self.assertEqual(resumed,sid)
            self.assertEqual(content["read_results"][0]["result"]["controls"][0]["value"],"Synthetic assembled final.")
            self.assertNotIn("read_catalog",content)
            return plan([action()])
        job=self.run_fake(respond,request)
        self.assertEqual(job["state"],"done")
        self.assertEqual(job["usage"],{"calls":2,"reported":2,"input_tokens":1050,"output_tokens":80,
                        "cached_tokens":240,"request_bytes":400,"resumed":1})
        self.assertNotIn(sid,json.dumps(job))

    def test_large_screen_is_bounded_for_model_but_original_values_remain_readable(self):
        request=self.large_screen();raw=json.dumps(request,ensure_ascii=False);self.assertGreater(len(raw),240000)
        view=P.model_request(request);self.assertLess(len(json.dumps(view,ensure_ascii=False)),160000)
        self.assertTrue(view['ui_overview']['has_more']);self.assertLessEqual(len(view['controls']),200)
        action_field=next(c for c in view['controls'] if c.get('id')=='actionText')
        self.assertTrue(action_field['value_omitted']);self.assertNotIn('value',action_field)
        read=P.ui_controls_page(request,{'refs':[action_field['ref']]});original=next(c for c in request['controls'] if c['ref']==action_field['ref'])
        self.assertEqual(read['controls'][0]['value'],original['value']);self.assertGreater(len(original['value']),60000)
        self.assertNotIn('value_omitted',original)
        self.assertEqual(P.ui_controls_page(request,{'ids':['button-1099']})['controls'][0]['id'],'button-1099')

    def test_large_select_options_and_text_reads_are_paged_without_silent_loss(self):
        request=self.large_screen()
        read=P.ui_controls_page(request,{'ids':['large-choice'],'option_offset':200,'option_limit':100})['controls'][0]
        self.assertEqual(read['options'][0]['value'],'choice-200');self.assertEqual(read['options_total'],500);self.assertTrue(read['options_has_more'])
        read=P.ui_controls_page(request,{'refs':['main:1','main:2'],'limit':2})
        self.assertEqual(len(read['controls']),1);self.assertTrue(read['has_more']);self.assertEqual(read['total'],2)
        for args in ({'limit':0},{'offset':-1},{'refs':'main:1'},{'option_limit':201}):
            with self.assertRaises(ValueError):P.ui_controls_page(request,args)

    def test_large_screen_read_then_replace_keeps_entire_original_for_exact_execution(self):
        request=self.large_screen()
        request['message']='통합 동작만 수정해줘'
        updated=action(kind='replace',target='main:3',before='',value='Updated complete synthetic action.')
        read={'path':'ui_controls','args':'{"ids":["actionText"]}'}
        job=self.run_fake([plan(reads=[read]),plan([updated])],request)
        self.assertEqual(job['state'],'done');self.assertEqual(self.helper.grok.complete.call_count,2)
        planned=job['production']['actions'][0]
        self.assertEqual(planned['before'],request['controls'][2]['value']);self.assertEqual(planned['value'],updated['value'])
        self.read.assert_not_called();self.writer.assert_not_called()

    def test_unread_preview_cannot_be_rewritten_and_feedback_allows_a_targeted_read(self):
        request=self.large_screen();updated=action(kind='replace',target='main:3',before='',value='Revised synthetic action.')
        def execute(system,payload,*args,**kwargs):
            if payload.get('action_feedback'):
                original=payload['read_results'][0]['result']['controls'][0]['value']
                self.assertEqual(original,request['controls'][2]['value'])
            return plan([updated])
        job=self.run_fake(execute,request)
        self.assertEqual(job['state'],'done');self.assertEqual(self.helper.grok.complete.call_count,2)
        self.assertEqual(job['production']['actions'][0]['before'],request['controls'][2]['value']);self.writer.assert_not_called()

    def test_focused_edit_keeps_long_target_and_makes_other_controls_available_on_request(self):
        request=self.large_screen()
        request.update(message='통합 동작을 부드럽게 수정해줘',contexts=[{'page':'main','active_tab':True,'final_mode':'automatic'}])
        view=P.model_request(request)
        controls={control['id']:control for control in view['controls']}
        self.assertEqual(controls['actionText']['value'],request['controls'][2]['value'])
        self.assertTrue(controls['final']['value_omitted'])
        self.assertNotIn('large-choice',controls)
        self.assertEqual(P.ui_controls_page(request,{'ids':['large-choice']})['total'],1)
        request['message']='카메라를 끝까지 고정해줘.'
        view=P.model_request(request)
        self.assertEqual(view['controls'][0]['id'],'style')
        self.assertEqual(view['controls'][0]['value'],request['controls'][3]['value'])

    def test_manual_prompt_edit_replans_against_final_without_discarding_other_text(self):
        summary=control(value='The block moves quickly.')
        final={**control(ref='main:2',value='The block moves quickly. Keep the taped marker visible.'),'id':'final'}
        request=P.validate_input({'message':'동작을 천천히 바꿔줘','controls':[summary,final],
                                  'contexts':[{'page':'main','active_tab':True,'final_mode':'manual'}]})
        self.assertIsNone(P.clear_prompt_plan({**request,'message':'동작만 비워줘'}))
        job=self.run_fake([plan([action(before='quickly',value='slowly')]),
                           plan([action(target='main:2',before='quickly',value='slowly')])],request)
        self.assertEqual(job['state'],'done')
        planned,=job['production']['actions']
        self.assertEqual(planned['target'],'main:2')
        self.assertEqual(P.replacement(final['value'],planned['before'],planned['value']),
                         'The block moves slowly. Keep the taped marker visible.')

    def test_large_pending_proposal_has_retrievable_full_new_text(self):
        request=self.large_screen();new='Revised synthetic scene. '*2500
        request['pending_proposal']={'actions':[action(kind='set',target='main:3',before=request['controls'][2]['value'],value=new)]}
        view=P.model_request(request);item=view['pending_proposal']['actions'][0]
        self.assertNotIn('before',item);self.assertTrue(item['value_omitted']);self.assertNotIn('value',item)
        read=P.ui_controls_page(request,{'proposal':True,'limit':1})['actions'][0]
        self.assertEqual(read['value'],new);self.assertNotIn('before',read)

    def test_all_user_facing_json_routes_are_available_without_binary_or_recursive_access(self):
        source=ast.parse((SOURCE/'server.py').read_text(encoding='utf-8-sig'))
        handler=next(item for item in source.body if isinstance(item,ast.ClassDef) and item.name=='H')
        post=next(item for item in handler.body if isinstance(item,ast.FunctionDef) and item.name=='do_POST')
        paths={item.value for item in ast.walk(post) if isinstance(item,ast.Constant) and isinstance(item.value,str) and item.value.startswith('/api/')}
        # Media upload and nested AI calls are confined to their own tabs.
        manual = {'/api/images/', '/api/images/generate', '/api/images/refine', '/api/character-swap/', '/api/character-swap/video', '/api/character-swap/preview',
                  '/api/character-swap/generate', '/api/character-swap/request', '/api/loras/install', '/api/lora-prefs'}
        paths-={'/api/ui-state', *manual};paths={path for path in paths if not path.startswith('/api/production-assistant/')}
        self.assertTrue(paths<=P.WRITES.keys())
        self.assertFalse(manual & P.WRITES.keys())
        for path in ('/api/video','/api/input','/api/gallery/thumbnail','/api/production-assistant/start', *manual):
            self.assertNotIn(path,P.READS)


class LoraActionTests(PlannerTests):
    """Only the LoRA action; the inherited planner tests run in their own class."""
    CATALOG={'loras':[
        {'name':'h3\\walk.safetensors','auto':{'h3':True},'effective':{'strength':0.8},'guide':{'title':'걷기','category':'동작','summary':'걷는 동작','words':['w4lk'],'example':'LONG_EXAMPLE_NOT_SENT'}},
        {'name':'h3\\style.safetensors','auto':{'h3':True},'effective':{'strength':1},'guide':{'title':'필름','category':'스타일','modes':['REF2VA']}},
        {'name':'frames.safetensors','auto':{'h3':True},'effective':{'strength':1},'guide':{'title':'첫끝 전용','modes':['FL2VA']}},
        {'name':'eros.safetensors','auto':{'h3':True},'effective':{'strength':1},'guide':{'title':'전용 모델','profile':'eros_max_v1'}},
        {'name':'turbo.safetensors','auto':{'h3':True,'turbo':True},'effective':{'strength':1,'steps':8},'guide':{'title':'가속'}}]}

    def setUp(self):
        super().setUp()
        self.read.return_value=self.CATALOG
        self.ask=lambda selected=(),**extra:P.validate_input({'message':'이 장면에 맞는 LoRA 넣어줘','controls':[control()],'contexts':[
            {'page':'main','active_tab':True,'mode':'REF2VA','lora_profile':'','loras':[{'name':n,'strength':v} for n,v in selected],**extra}]})

    def lora(self,**args):
        return action('api',target='',before='',value='',path=P.LORA_ACTION,args=json.dumps(args),label='모델이 쓴 설명')

    def test_reads_a_short_list_then_proposes_the_real_change(self):
        result=self.run_fake([plan(reads=[{'path':'loras','args':'{"q":"걷기"}'}]),
            plan([self.lora(set=[{'name':'h3/walk.safetensors'},{'name':'style.safetensors','strength':0.5}])],intent='propose')],
            self.ask([('h3\\style.safetensors',1)]))
        self.assertEqual(result['state'],'done',result.get('error'))
        reads=self.helper.grok.complete.call_args_list[-1].args[1]['read_results'];listed=reads[0]['result']
        self.assertEqual([row['title'] for row in reads[1]['result']['loras']],['걷기'])
        self.assertEqual([row['title'] for row in listed['loras']],['걷기','필름','가속'])
        self.assertNotIn('LONG_EXAMPLE',json.dumps(listed))
        step=result['production']['actions'][0]
        self.assertEqual(step['label'],'LoRA · 추가 걷기 0.8 / 강도 필름 1 → 0.5')
        self.assertEqual(json.loads(step['args']),{'page':'main','set':[{'name':'h3\\walk.safetensors','strength':0.8},{'name':'h3\\style.safetensors','strength':0.5}],'remove':[]})
        self.assertFalse(result['production']['auto_prompt']);self.writer.assert_not_called()

    def test_invalid_choices_are_corrected_before_review(self):
        for bad,reason in (({'set':[{'name':'missing.safetensors'}]},'lora_not_installed'),
                           ({'set':[{'name':'frames.safetensors'}]},'lora_incompatible'),
                           ({'set':[{'name':'eros.safetensors'}]},'lora_incompatible'),
                           ({'set':[{'name':'h3/walk.safetensors','strength':3}]},'lora_strength'),
                           ({'remove':['h3/walk.safetensors']},'lora_not_selected')):
            with self.subTest(reason=reason,bad=bad):
                self.setUp()
                result=self.run_fake([plan([self.lora(**bad)]),plan([self.lora(set=[{'name':'h3/walk.safetensors'}])])],self.ask())
                self.assertEqual(result['state'],'done',result.get('error'));self.assertEqual(self.helper.grok.complete.call_count,2)
                self.assertEqual(result['production']['actions'][0]['label'],'LoRA · 추가 걷기 0.8')
                self.setUp()
                result=self.run_fake([plan([self.lora(**bad)])]*2,self.ask())
                self.assertEqual(result['state'],'error');self.assertIn('LoRA',result['error'])

    def test_the_list_is_supplied_only_for_lora_requests(self):
        self.run_fake([plan(intent='explain')],self.ask())
        self.assertIn('read_results',self.helper.grok.complete.call_args.args[1])
        self.setUp();request=self.ask();request['message']='동작을 천천히 바꿔줘'
        self.run_fake([plan([action()])],request)
        self.assertNotIn('read_results',self.helper.grok.complete.call_args.args[1]);self.read.assert_not_called()
        self.setUp();self.read.side_effect=OSError('offline')
        self.assertEqual(self.run_fake([plan(intent='explain')]*2,self.ask())['state'],'done')

    def test_limit_noop_and_removal(self):
        many=[(f'old{i}.safetensors',1) for i in range(10)]
        with self.assertRaises(P.InvalidLora):P.resolve_loras(plan([self.lora(set=[{'name':'h3/walk.safetensors'}])]),self.ask(many),self.CATALOG)
        kept=P.resolve_loras(plan([self.lora(remove=['old1.safetensors'],set=[{'name':'h3/walk.safetensors'}])]),self.ask(many),self.CATALOG)
        self.assertEqual(kept['actions'][0]['label'],'LoRA · 빼기 old1.safetensors / 추가 걷기 0.8')
        same=P.resolve_loras(plan([self.lora(set=[{'name':'h3/walk.safetensors','strength':0.8}])]),self.ask([('h3\\walk.safetensors',0.8)]),self.CATALOG)
        self.assertEqual(same['actions'],[])
        with self.assertRaises(ValueError):P.resolve_loras(plan([self.lora(page='story',set=[])]),self.ask(),self.CATALOG)

    def test_applied_in_the_browser_and_never_sent_to_the_app_api(self):
        result=self.run_fake([plan([self.lora(set=[{'name':'h3/walk.safetensors'}])])],self.ask())
        identity=result['production']['plan_id'];step=self.manager.claim({'plan_id':identity,'index':0})['action']
        with self.assertRaises(ValueError):self.manager.execute_api({'plan_id':identity,'index':0,'args':json.loads(step['args'])})
        self.writer.assert_not_called()
        self.assertEqual(self.manager.finish({'plan_id':identity,'index':0,'ok':True})['state'],'done')
        self.assertTrue(self.manager.claim({'plan_id':identity,'index':0})['already_claimed'])


# The subclass reuses setUp and run_fake only.
for _name in [name for name in dir(PlannerTests) if name.startswith('test_')]:
    if _name not in vars(LoraActionTests):setattr(LoraActionTests,_name,None)


class NativeBridgeTests(unittest.TestCase):
    def setUp(self):
        self.graph={'director':{'inputs':{'prompt':'summary: A block slides.\n\ndetailed_description: The block moves slowly.'}},'other':{'inputs':{'value':'UNCHANGED'}}}
        self.raw={'queue_running':[],'queue_pending':[[1,'b',self.graph,{},[]]]}
        self.db=[{'id':'b','prompt':'STALE HISTORY TEXT','images':['PRIVATE_PHOTO_PATH'],'video':{'filename':'PRIVATE_RESULT'},'ui':{'f':{'summary':'A block slides.'},'shots':[[0,'The block moves slowly.']]}}]
        self.calls=[]
        def comfy(path,data=None,headers=None):
            self.calls.append((path,json.loads(data) if data else None))
            if path=='/queue' and data is None:return io.BytesIO(json.dumps(self.raw).encode())
            return io.BytesIO(b'{}')
        self.replace=MagicMock(return_value={'prompt_verified':True})
        self.env={'json':json,'hashlib':hashlib,'time':__import__('time'),'urllib':urllib,'comfy':comfy,'HLOCK':threading.Lock(),'PLOCK':threading.Lock(),'QUEUE_EDIT_LOCK':threading.Lock(),'HIST_DB':self.db,'PROGRESS':{'b':{'pct':12}},'DIRECTOR':'director','PRODUCTION_READS':P.READS,'PRODUCTION_WRITES':P.WRITES,'_status':lambda pid,queue:{'state':'unknown'},'hist_result':MagicMock(),'replace_queued_prompt':self.replace,'_save_json':MagicMock(),'HIST':'SYNTHETIC','PORT':8190}
        self.env['BULK_PROGRESS']=BulkProgress()
        self.env['validate_continuation_prompt']=validate_continuation_prompt
        source=ast.parse((SOURCE/'server.py').read_text(encoding='utf-8-sig'));functions=[item for item in source.body if isinstance(item,ast.FunctionDef) and (item.name.startswith('production_') or item.name=='commit_bulk_history')]
        exec(compile(ast.Module(body=functions,type_ignores=[]),'<synthetic native bridge>','exec'),self.env)
        from types import SimpleNamespace
        self.env['bulk_queue_editor']=lambda:SimpleNamespace(apply=self.apply_bulk)

    def apply_bulk(self, changes):
        state=json.load(self.env['comfy']('/queue'))
        pending={row[1]:row for row in state['queue_pending']}
        verified=[];failed=[]
        for change in changes:
            if change['id'] not in pending or pending[change['id']][2]!=change['before']:
                failed.append({'id':change['id'],'error':'Synthetic race'});continue
            try:
                result=self.replace(change['id'],change['prompt'],expected_graph=change['before'])
                if not result.get('prompt_verified'):raise ValueError('Synthetic verification failed')
                verified.append(change)
            except (OSError,ValueError) as exc:failed.append({'id':change['id'],'error':str(exc)})
        if verified:self.env['commit_bulk_history'](verified)
        return verified,failed

    def with_builder(self):
        text=self.graph['director']['inputs']['prompt']
        builder={'prompt_mode':'simple','simple_prompt':text,'mode':'REF2VA','duration':8,'unchanged':'KEEP'}
        timeline={'builder_state':dict(builder),'resolved_prompt':text,'continuity':{'continuation_prompt':text,'keep':'KEEP'},'items':[{'synthetic_reference':'KEEP'}]}
        self.graph['director']['inputs'].update(builder_state=json.dumps(builder),timeline_data=json.dumps(timeline),external_prompt_overwrite='')

    def assert_mirrors(self,graph,text):
        d=graph['director']['inputs'];b=json.loads(d['builder_state']);tl=json.loads(d['timeline_data'])
        self.assertEqual(d['prompt'],text);self.assertEqual(b['simple_prompt'],text);self.assertEqual(b['prompt_mode'],'simple')
        self.assertEqual(tl['builder_state']['simple_prompt'],text);self.assertEqual(tl['resolved_prompt'],text);self.assertEqual(tl['continuity']['continuation_prompt'],'')
        self.assertEqual(b['unchanged'],'KEEP');self.assertEqual(tl['continuity']['keep'],'KEEP');self.assertEqual(tl['items'],[{'synthetic_reference':'KEEP'}])

    def test_queue_prompt_update_respects_continuation_limit_only_with_a_source(self):
        self.with_builder()
        edit = self.env['production_prompt_graph']
        oversized = 'Synthetic action. ' * 3000
        self.assert_mirrors(edit(self.graph, oversized), oversized)
        director = self.graph['director']['inputs']
        timeline = json.loads(director['timeline_data'])
        timeline['continuity'].update(version=3, source_kind='video', source_video_id='synthetic-parent')
        director['timeline_data'] = json.dumps(timeline)
        with self.assertRaisesRegex(ValueError, '50,000자'):
            edit(self.graph, oversized)
        generated = edit(self.graph, 'The block continues sliding.')
        continuation = json.loads(generated['director']['inputs']['timeline_data'])['continuity']
        self.assertEqual(continuation['continuation_prompt'], 'The block continues sliding.')
        self.assertEqual(continuation['source_video_id'], 'synthetic-parent')

    def test_repeated_whole_queue_apply_updates_actual_dasiwa_builder_and_all_mirrors(self):
        self.with_builder()
        def apply(pid,graph,expected_graph):
            self.assertEqual(self.raw['queue_pending'][0][2],expected_graph)
            self.raw['queue_pending'][0][2]=graph
            return {'prompt_verified':True}
        self.replace.side_effect=apply
        helper_path=ROOT/'ComfyUI/custom_nodes/ComfyUI-DaSiWa-Nodes/nodes/helper_minimax_h3_prompt_builder.py'
        native=None
        if helper_path.exists():
            spec=importlib.util.spec_from_file_location('synthetic_native_prompt_helper',helper_path);native=importlib.util.module_from_spec(spec);spec.loader.exec_module(native)
        for text in ('summary: First revision.','summary: Second revision.','summary: Third revision.'):
            snapshot=self.env['production_queue_snapshot']()
            result=self.env['production_write_api']('/api/production-assistant/patch-queue',{'all_pending':True,'prompt':text},snapshot)
            self.assertEqual(result['verified_count'],1);graph=self.raw['queue_pending'][0][2]
            self.assert_mirrors(graph,text)
            if native:self.assertEqual(native.build_prompt(json.loads(graph['director']['inputs']['builder_state'])),text)
            self.assertEqual(graph['other'],self.graph['other']);self.assertEqual(self.db[0]['ui']['final'],text)
        self.assertEqual(self.raw['queue_pending'][0][0:2],[1,'b']);self.assertEqual(self.replace.call_count,3)

    def test_partial_patch_updates_native_mirrors_and_external_literal(self):
        self.with_builder();self.graph['director']['inputs']['external_prompt_overwrite']=self.graph['director']['inputs']['prompt']
        snapshot=self.env['production_queue_snapshot']();snapshot['prompt_hashes']={'b':hashlib.sha256(self.graph['director']['inputs']['prompt'].encode()).hexdigest()}
        self.env['production_write_api']('/api/production-assistant/patch-queue',{'id':'b','edits':[{'before':'slowly','after':'quickly'}]},snapshot)
        graph=self.replace.call_args.args[1];self.assert_mirrors(graph,graph['director']['inputs']['prompt'])
        self.assertEqual(graph['director']['inputs']['external_prompt_overwrite'],graph['director']['inputs']['prompt'])

    def test_face_side_placeholder_never_reaches_the_queued_graph(self):
        # 도우미가 최종 프롬프트를 통째로 바꿀 때 {{face_side}} 는 등록 때와 같은 규칙으로 방향 낱말이 된다. 이력의 글은 자리표시를 그대로 둔다.
        self.with_builder();text='summary: The person looks to the {{face_side}} side of the frame.'
        def apply(pid,graph,expected_graph):
            self.raw['queue_pending'][0][2]=graph;return {'prompt_verified':True}
        self.replace.side_effect=apply
        cases=[({'used':'left','side':'left','offset':-0.3},{},'left'),          # 등록 때 재 둔 방향
               (None,{},'right'),                                               # 잴 방법이 없으면 등록 때의 기본값
               (None,{'judge_face_side':lambda raw:{'side':'left','offset':-0.2,'used':'left'},'input_bytes':lambda name:b'synthetic'},'left'),
               (None,{'judge_face_side':lambda raw:{'side':'left','offset':-0.2,'used':'left'},'input_bytes':MagicMock(side_effect=OSError('offline'))},'right')]
        for saved,tools,expected in cases:
            for bulk in (False,True):
                with self.subTest(saved=saved,tools=sorted(tools),bulk=bulk):
                    for name in ('judge_face_side','input_bytes'):self.env.pop(name,None)
                    self.env.update(tools);self.db[0].pop('face_side',None)
                    if saved:self.db[0]['face_side']=dict(saved)
                    snapshot=self.env['production_queue_snapshot']()
                    snapshot['prompt_hashes']={'b':hashlib.sha256(self.raw['queue_pending'][0][2]['director']['inputs']['prompt'].encode()).hexdigest()}
                    args={'all_pending':True,'prompt':text} if bulk else {'id':'b','prompt':text}
                    self.env['production_write_api']('/api/production-assistant/patch-queue',args,snapshot)
                    graph=self.raw['queue_pending'][0][2];resolved=text.replace('{{face_side}}',expected)
                    self.assert_mirrors(graph,resolved);self.assertNotIn('{{',json.dumps(graph))
                    self.assertEqual(self.db[0]['prompt'],text);self.assertEqual(self.db[0]['ui']['final'],text)
                    self.assertEqual(self.db[0]['face_side']['used'],expected)
        self.assertEqual(self.env['production_face_side']('no placeholder here',None),('no placeholder here',None))

    def test_invalid_builder_or_connected_override_never_submits_or_changes_original(self):
        for bad in ({'builder_state':'bad json'},{'builder_state':'[]'},{'timeline_data':'[]'},{'external_prompt_overwrite':['linked',0]}):
            graph=json.loads(json.dumps(self.graph));graph['director']['inputs'].update(bad);before=json.loads(json.dumps(graph))
            with self.assertRaises(ValueError):self.env['production_prompt_graph'](graph,'New synthetic prompt.')
            self.assertEqual(graph,before)
        self.replace.assert_not_called()

    def test_repair_only_confirmed_saved_pending_edits_and_dry_run_has_no_effect(self):
        self.with_builder();old=self.graph['director']['inputs']['prompt'];new='summary: Saved revision.'
        self.graph['director']['inputs']['prompt']=new;self.db[0].update(prompt=new,edited_at=1);self.db[0]['ui']['final']=new
        running=json.loads(json.dumps(self.graph));self.raw['queue_running']=[[0,'running',running,{},[]]];self.db.append({'id':'running','prompt':new,'edited_at':1,'ui':{'final':new}})
        result=self.env['production_repair_prompt_state']();self.assertEqual(result['eligible'],1);self.replace.assert_not_called()
        result=self.env['production_repair_prompt_state'](False);self.assertEqual(result['repaired'],1)
        self.assertEqual(self.replace.call_args.args[0],'b');self.assert_mirrors(self.replace.call_args.args[1],new)
        self.assertEqual(json.loads(running['director']['inputs']['builder_state'])['simple_prompt'],old)
        self.assertFalse(any(key in result for key in ('prompt','id','images')))
        self.replace.reset_mock();self.db[0]['ui']['final']='Different edit.'
        self.assertEqual(self.env['production_repair_prompt_state'](False)['eligible'],0);self.replace.assert_not_called()

    def test_queue_snapshot_has_only_status_and_native_prompt_read_is_targeted(self):
        snapshot=self.env['production_queue_snapshot']();self.assertNotIn('PRIVATE',json.dumps(snapshot));self.assertNotIn('prompt',json.dumps(snapshot))
        value=self.env['production_queue_item']({'position':1},snapshot)
        self.assertEqual(value['prompt'],self.graph['director']['inputs']['prompt']);self.assertNotIn('PRIVATE',json.dumps(value));self.assertNotIn('STALE',json.dumps(value))

    def test_queue_prompt_patch_changes_only_requested_bytes_and_keeps_graph_settings(self):
        snapshot=self.env['production_queue_snapshot']();item=self.env['production_queue_item']({'id':'b'},snapshot);snapshot['prompt_hashes']={'b':item['prompt_hash']}
        result=self.env['production_write_api']('/api/production-assistant/patch-queue',{'id':'b','edits':[{'before':'slowly','after':'very slowly'}]},snapshot)
        self.assertTrue(result['prompt_verified']);new=self.replace.call_args.args[1]
        self.assertEqual(new['other'],self.graph['other']);self.assertEqual(new['director']['inputs']['prompt'],self.graph['director']['inputs']['prompt'].replace('slowly','very slowly'))
        self.assertEqual(self.replace.call_args.kwargs['expected_graph'],self.graph)
        self.assertEqual(self.db[0]['ui']['final'],new['director']['inputs']['prompt']);self.assertEqual(self.db[0]['images'],['PRIVATE_PHOTO_PATH'])

    def test_changed_prompt_or_started_job_is_not_overwritten(self):
        snapshot=self.env['production_queue_snapshot']();snapshot['prompt_hashes']={'b':'stale-hash'}
        with self.assertRaises(ValueError):self.env['production_write_api']('/api/production-assistant/patch-queue',{'id':'b','edits':[{'before':'slowly','after':'fast'}]},snapshot)
        self.replace.assert_not_called()
        self.raw['queue_running']=self.raw['queue_pending'];self.raw['queue_pending']=[]
        with self.assertRaises(ValueError):self.env['production_validate_write']({'path':'/api/cancel','args':'{"ids":["b"]}'},snapshot)
        self.assertFalse(any(path=='/interrupt' for path,_ in self.calls))

    def test_bulk_prompt_patch_covers_more_than_one_page_and_preserves_each_graph(self):
        self.raw['queue_pending']=[];self.db.clear()
        for number in range(25):
            graph={'director':{'inputs':{'prompt':f'Unique scene {number}. Common text.'}},'other':{'inputs':{'seed':number}}}
            self.raw['queue_pending'].append([number,f'job-{number}',graph,{},[]]);self.db.append({'id':f'job-{number}','images':['PRIVATE_PHOTO'],'ui':{}})
        self.raw['queue_pending'].append([30,'foreign',self.graph,{},[]])
        self.raw['queue_running']=[[0,'running',self.graph,{},[]]];self.db.append({'id':'running'})
        snapshot=self.env['production_queue_snapshot']()
        result=self.env['production_write_api']('/api/production-assistant/patch-queue',{'all_pending':True,'edits':[{'before':'Common text.','after':'Revised common text.'}]},snapshot)
        self.assertEqual(result['target_count'],25);self.assertEqual(result['updated_count'],25);self.assertEqual(result['verified_count'],25)
        status=self.env['BULK_PROGRESS'].snapshot();self.assertEqual(status['processed'],25);self.assertEqual(status['state'],'done');self.assertEqual(status['verified'],25)
        for number,call in enumerate(self.replace.call_args_list):
            pid,graph=call.args
            self.assertEqual(pid,f'job-{number}');self.assertEqual(graph['other']['inputs']['seed'],number)
            self.assertEqual(graph['director']['inputs']['prompt'],f'Unique scene {number}. Revised common text.')
            self.assertEqual(call.kwargs['expected_graph']['director']['inputs']['prompt'],f'Unique scene {number}. Common text.')
        self.assertEqual(self.db[0]['images'],['PRIVATE_PHOTO']);self.assertEqual([r[1] for r in self.raw['queue_pending']], [f'job-{n}' for n in range(25)]+['foreign'])
        self.assertEqual(self.raw['queue_running'][0][1],'running')

    def test_real_six_hundred_assistant_batch_uses_shared_editor_and_preserves_graph_settings(self):
        from queue_bulk import QueueBulkEditor
        from test_queue_bulk import Backend
        import tempfile,copy
        backend=Backend(0);self.db.clear()
        for index in range(600):
            graph={'director':{'inputs':{'prompt':f'Synthetic scene {index}. Common text.'}},'other':{'inputs':{'seed':index}}}
            backend.pending.append([index,f'synthetic-{index}',graph,{'synthetic_metadata':index},[]])
            self.db.append({'id':f'synthetic-{index}','images':['SYNTHETIC'],'ui':{'f':{'summary':'Synthetic'}},'seed':index})
        backend.running=[[-1,'running',copy.deepcopy(backend.pending[0][2]),{},[]]]
        self.env['comfy']=backend.request
        with tempfile.TemporaryDirectory() as tmp:
            def save(path,value):
                from pathlib import Path
                Path(path).write_text(json.dumps(value),encoding='utf8')
            self.env['bulk_queue_editor']=lambda:QueueBulkEditor(backend.request,self.env['QUEUE_EDIT_LOCK'],tmp,save,self.env['commit_bulk_history'])
            snapshot={'items':[],'prompt_hashes':{}}
            result=self.env['production_write_api']('/api/production-assistant/patch-queue',
                {'all_pending':True,'edits':[{'before':'Common text.','after':'Updated common text.'}]},snapshot)
        self.assertEqual(result['verified_count'],600);self.assertEqual(result['failed'],[])
        self.assertEqual(sum(path=='/queue' and body is None for path,body in backend.calls),49)
        self.assertEqual(self.env['_save_json'].call_count,24)
        self.assertEqual(backend.running[0][1],'running')
        saved={entry['id']:entry for entry in self.db}
        for row in backend.pending:
            index=row[0];text=f'Synthetic scene {index}. Updated common text.'
            self.assertEqual(row[2]['director']['inputs']['prompt'],text)
            self.assertEqual(row[2]['other']['inputs']['seed'],index)
            self.assertEqual(saved[row[1]]['seed'],index)
            self.assertEqual(saved[row[1]]['images'],['SYNTHETIC'])
            self.assertEqual(saved[row[1]]['ui']['final'],text)
        self.assertEqual(self.env['BULK_PROGRESS'].snapshot()['verified'],600)

    def test_selected_batch_reports_mismatches_and_does_not_touch_foreign_jobs(self):
        self.raw['queue_pending'].append([2,'c',{'director':{'inputs':{'prompt':'Different content.'}}},{},[]]);self.db.append({'id':'c'})
        snapshot=self.env['production_queue_snapshot']()
        result=self.env['production_write_api']('/api/production-assistant/patch-queue',{'ids':['b','c'],'edits':[{'before':'slowly','after':'fast'}]},snapshot)
        self.assertEqual(result['updated_count'],1);self.assertEqual([x['id'] for x in result['failed']],['c'])
        status=self.env['BULK_PROGRESS'].snapshot();self.assertEqual(status['processed'],2);self.assertEqual(status['failed'],1);self.assertEqual(status['succeeded'],1)
        self.assertEqual(self.replace.call_count,1)
        with self.assertRaises(ValueError):self.env['production_write_api']('/api/production-assistant/patch-queue',{'ids':['foreign'],'edits':[{'before':'slowly','after':'fast'}]},snapshot)

    def test_bulk_race_never_changes_a_started_job(self):
        snapshot=self.env['production_queue_snapshot']();original=self.env['comfy'];reads=[0]
        def race(path,data=None,headers=None):
            if path=='/queue' and data is None:
                reads[0]+=1
                if reads[0]==2:self.raw['queue_running']=self.raw['queue_pending'];self.raw['queue_pending']=[]
            return original(path,data,headers)
        self.env['comfy']=race
        result=self.env['production_write_api']('/api/production-assistant/patch-queue',{'all_pending':True,'edits':[{'before':'slowly','after':'fast'}]},snapshot)
        self.assertEqual(result['updated_count'],0);self.assertEqual(len(result['failed']),1);self.replace.assert_not_called()

    def test_pending_cancel_never_interrupts_a_job_that_starts_during_delete(self):
        snapshot=self.env['production_queue_snapshot']()
        original=self.env['comfy']
        def race(path,data=None,headers=None):
            if path=='/queue' and data:
                self.raw['queue_running']=self.raw['queue_pending'];self.raw['queue_pending']=[]
            return original(path,data,headers)
        self.env['comfy']=race
        self.env['production_write_api']('/api/cancel',{'ids':['b']},snapshot)
        self.assertEqual(self.raw['queue_running'][0][1],'b')
        self.assertTrue(any(path=='/queue' and data=={'delete':['b']} for path,data in self.calls));self.assertFalse(any(path=='/interrupt' for path,_ in self.calls))


if __name__=='__main__':unittest.main()
