import { defineObject, FieldType } from 'twenty-sdk/define';
import { IDS } from '../constants/ids.ts';

export default defineObject({
  universalIdentifier: IDS.EVALUATION_OBJECT,
  nameSingular: 'supportEvaluation', namePlural: 'supportEvaluations',
  labelSingular: 'Evaluation', labelPlural: 'Evaluations',
  description: 'Human review of a specific case or message, with follow-up and a suggested reply.',
  icon: 'IconClipboardCheck',
  fields: [
    {universalIdentifier:IDS.EVALUATION_EXTERNALKEY,name:'externalKey',label:'External key',type:FieldType.TEXT,icon:'IconHash',description:'Optional. Unique key for imports from external systems.'},
    {universalIdentifier:IDS.EVALUATION_TARGETSCOPE,name:'targetScope',label:'Scope',type:FieldType.SELECT,icon:'IconListCheck',options:[
      {value:'CASE',label:'Entire conversation',position:0,color:'blue'},
      {value:'MESSAGE',label:'Specific message',position:1,color:'green'},
    ]},
    {universalIdentifier:IDS.EVALUATION_VERDICT,name:'verdict',label:'Evaluation outcome',type:FieldType.SELECT,icon:'IconScale',defaultValue:"'PENDING'",options:[
      {value:'PENDING',label:'Awaiting review',position:0,color:'gray'},
      {value:'CORRECT',label:'Healthy',position:1,color:'green'},
      {value:'INCORRECT',label:'Incorrect',position:2,color:'red'},
      {value:'PARTIAL',label:'Partial',position:3,color:'orange'},
    ]},
    {universalIdentifier:IDS.EVALUATION_SCORE,name:'score',label:'Optional score (1–5)',type:FieldType.NUMBER,icon:'IconStar'},
    {universalIdentifier:IDS.EVALUATION_COMMENT,name:'comment',label:'Comment',type:FieldType.TEXT,icon:'IconNotes'},
    {universalIdentifier:IDS.EVALUATION_CORRECTION,name:'proposedCorrection',label:'Suggested correction',type:FieldType.TEXT,icon:'IconPencil'},
    {universalIdentifier:IDS.EVALUATION_REVIEWER,name:'reviewer',label:'Evaluated by',type:FieldType.TEXT,icon:'IconUser'},
    {universalIdentifier:IDS.EVALUATION_REVIEWEDAT,name:'reviewedAt',label:'Evaluation date',type:FieldType.DATE_TIME,icon:'IconCalendarCheck'},
    {universalIdentifier:IDS.EVALUATION_FOLLOWUP,name:'followupStatus',label:'Follow-up',type:FieldType.SELECT,icon:'IconListCheck',defaultValue:"'NOT_REQUIRED'",options:[
      {value:'NOT_REQUIRED',label:'Not required',position:0,color:'gray'},
      {value:'PENDING',label:'Pending',position:1,color:'orange'},
      {value:'IN_PROGRESS',label:'In progress',position:2,color:'blue'},
      {value:'DONE',label:'Completed',position:3,color:'green'},
    ]},
    {universalIdentifier:IDS.EVALUATION_LINKED_TASK,name:'linkedTaskId',label:'Twenty task ID',type:FieldType.TEXT,icon:'IconListCheck',description:'Optional reference to a native Twenty task. The integration verifies and links it.'},
  ],
});
