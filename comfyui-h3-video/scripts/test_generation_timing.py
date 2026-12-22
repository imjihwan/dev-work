"""Synthetic native timestamps and history only; never reads user media or jobs."""
import ast
import io
import json
import math
from pathlib import Path
import threading
import time
import unittest
import urllib.parse
from unittest.mock import MagicMock

ROOT=Path(__file__).resolve().parents[1]
TREE=ast.parse((ROOT/'simple_ui/server.py').read_text(encoding='utf-8-sig'))


class TimingTests(unittest.TestCase):
    def setUp(self):
        self.row={'id':'synthetic','state':'queued','t':1,'images':['synthetic-reference.png']}
        self.save=MagicMock();self.gallery=MagicMock()
        self.env={'json':json,'math':math,'time':time,'urllib':__import__('urllib'),'HLOCK':threading.Lock(),'HIST_DB':[self.row],
                  'HIST':'synthetic-only','_save_json':self.save,'GALLERY':self.gallery,'backend_restart_hold':lambda pid:None,
                  'video_of':lambda entry:{'filename':'synthetic.mp4'},'PROGRESS':{},'PLOCK':threading.Lock()}
        functions=[n for n in TREE.body if isinstance(n,ast.FunctionDef) and n.name in ('execution_timing','hist_result','_status','_queue_state','_on_message','_bump','hist_list')]
        exec(compile(ast.Module(body=functions,type_ignores=[]),'<synthetic timing>','exec'),self.env)

    def entry(self,terminal='execution_success',end=85000):
        return {'status':{'status_str':'success' if terminal=='execution_success' else 'error','messages':[
            ['execution_start',{'timestamp':1000000}],['execution_cached',{'timestamp':1001000}],
            [terminal,{'timestamp':1000000+end}]]}}

    def test_generation_time_excludes_queue_wait_and_survives_ui_restarts(self):
        entry=self.entry(end=85123)
        self.env['comfy']=lambda path:io.BytesIO(json.dumps({'synthetic':entry}).encode())
        status=self.env['_status']('synthetic');self.env['hist_result']('synthetic',status)
        self.assertEqual(self.row['generation_seconds'],85.123)
        self.assertEqual(self.row['generation_started_at'],1000)
        self.assertEqual(self.row['generation_finished_at'],1085.123)
        self.assertNotEqual(self.row['generation_seconds'],self.row['t_end']-self.row['t'])
        self.assertEqual(self.gallery.remember.call_args.args[0][0]['generation_seconds'],85.123)

    def test_old_work_without_native_timestamps_is_not_estimated(self):
        for entry in ({},{'status':{'messages':[]}}, {'status':{'messages':[['execution_start',{'timestamp':1000}]]}}):
            self.assertEqual(self.env['execution_timing'](entry),{})

    def test_error_and_interruption_include_actual_execution_time(self):
        for event in ('execution_error','execution_interrupted'):
            self.assertEqual(self.env['execution_timing'](self.entry(event))['generation_seconds'],85)

    def test_invalid_or_reversed_timestamps_are_ignored(self):
        for stamp in (-1,True,float('nan'),float('inf'),'1000'):
            entry={'status':{'messages':[['execution_start',{'timestamp':stamp}],['execution_success',{'timestamp':2000}]]}}
            self.assertEqual(self.env['execution_timing'](entry),{})
        self.assertEqual(self.env['execution_timing'](self.entry(end=-10)),{})

    def test_latest_attempt_and_subsecond_values(self):
        entry=self.entry();entry['status']['messages'] += [['execution_start',{'timestamp':2000000}],['execution_success',{'timestamp':2000250}]]
        self.assertEqual(self.env['execution_timing'](entry)['generation_seconds'],.25)

    def test_late_timing_enriches_done_history_once(self):
        self.row.update(state='done',video={'filename':'synthetic.mp4'})
        status={'state':'done','video':self.row['video'],**self.env['execution_timing'](self.entry())}
        self.env['hist_result']('synthetic',status);self.env['hist_result']('synthetic',status)
        self.assertEqual(self.row['generation_seconds'],85);self.save.assert_called_once()

    def test_execution_start_is_recorded_before_registration_and_does_not_change_on_progress(self):
        self.env['_on_message']({'type':'execution_start','data':{'prompt_id':'synthetic','timestamp':1000000}})
        self.assertEqual(self.row['generation_started_at'],1000);self.assertFalse(self.env['PROGRESS']['synthetic']['elapsed_estimated'])
        self.save.assert_called_once()
        status=self.env['_queue_state']('synthetic',{'queue_running':[[1,'synthetic']],'queue_pending':[]})
        self.assertEqual(status['generation_started_at'],1000)
        self.env['stage_of']=lambda value:(15,82,'Synthetic')
        self.env['_on_message']({'type':'progress','data':{'prompt_id':'synthetic','node':'n','value':1,'max':2}})
        self.assertEqual(self.env['PROGRESS']['synthetic']['generation_started_at'],1000)

    def test_native_loop_sampler_progress_resolves_to_original_node(self):
        self.env['PROGRESS']['synthetic'] = {'classes': {'sample': 'SamplerCustomAdvanced'}, 'pct': 15}
        stage = MagicMock(return_value=(15, 82, '영상 생성'))
        self.env['stage_of'] = stage
        self.env['_on_message']({'type': 'progress', 'data': {
            'prompt_id': 'synthetic', 'node': 'end.0.0.0_sample', 'value': 4, 'max': 8,
        }})
        stage.assert_called_once_with('SamplerCustomAdvanced')
        self.assertEqual(self.env['PROGRESS']['synthetic']['pct'], 48.5)

    def test_start_event_resets_an_observed_or_previous_attempt_clock(self):
        self.env['PROGRESS']['synthetic']={'classes':{},'pct':80,'generation_started_at':10,'elapsed_estimated':True,'elapsed_only':True}
        self.row.update(generation_seconds=99,generation_finished_at=100)
        self.env['_on_message']({'type':'execution_start','data':{'prompt_id':'synthetic','timestamp':2000000}})
        self.assertEqual(self.env['PROGRESS']['synthetic']['generation_started_at'],2000)
        self.assertNotIn('generation_seconds',self.row);self.assertNotIn('elapsed_only',self.env['PROGRESS']['synthetic'])

    def test_ui_restart_checks_only_running_job_and_preserves_its_clock(self):
        tree=ast.parse((ROOT/'scripts/prepare_ui_restart.py').read_text(encoding='utf-8'))
        loop=next(n for n in tree.body if isinstance(n,ast.For) and isinstance(n.target,ast.Name) and n.target.id=='item')
        jobs=[[n,f'synthetic-{n}',{'n':{'class_type':'Synthetic'}},{'client_id':'client'}] for n in range(610)]
        read=MagicMock(return_value={'pct':42,'generation_started_at':1000,'elapsed_estimated':False})
        env={'jobs':jobs,'running_ids':{'synthetic-0'},'read':read,'urllib':__import__('urllib'),'progress':{},'clients':[]}
        exec(compile(ast.Module(body=[loop],type_ignores=[]),'<synthetic UI restart>','exec'),env)
        read.assert_called_once();self.assertEqual(len(env['progress']),610)
        self.assertEqual(env['progress']['synthetic-0']['generation_started_at'],1000)
        self.assertFalse(env['progress']['synthetic-0']['elapsed_estimated']);self.assertEqual(env['progress']['synthetic-609']['pct'],0)

    def test_exact_history_id_returns_only_that_job_and_missing_ids_never_fall_back(self):
        self.row['state']='done'
        self.env['HIST_DB'].append({'id':'unrelated','state':'done','prompt':'UNRELATED_PRIVATE_TEXT'})
        result=self.env['hist_list'](0,20,'synthetic')
        self.assertEqual(result['total'],1);self.assertEqual(result['items'][0]['id'],'synthetic')
        self.assertNotIn('UNRELATED_PRIVATE_TEXT',json.dumps(result))
        self.assertEqual(self.env['hist_list'](0,20,'missing'),{'items':[],'total':0})
        self.assertEqual(self.env['hist_list'](0,20)['total'],2)

    def test_history_page_that_observes_completion_carries_end_time_and_duration(self):
        entry=self.entry(end=85123)
        def comfy(path,*args,**kwargs):
            if path=='/queue':return io.BytesIO(json.dumps({'queue_running':[],'queue_pending':[]}).encode())
            return io.BytesIO(json.dumps({'synthetic':entry}).encode())
        self.env['comfy']=comfy
        item=self.env['hist_list'](0,20)['items'][0]
        self.assertEqual(item['state'],'done');self.assertEqual(item['generation_seconds'],85.123);self.assertIn('t_end',item)
        # The page is a copy: later edits to the live entry cannot alter an answer already built.
        self.row['state']='changed-later';self.assertEqual(item['state'],'done')
        self.assertEqual(len(self.env['hist_list'](-5,0)['items']),1)


if __name__=='__main__':unittest.main()
