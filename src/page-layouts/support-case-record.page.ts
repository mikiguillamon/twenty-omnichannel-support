import { definePageLayout, PageLayoutTabLayoutMode } from 'twenty-sdk/define';
import { IDS } from '../constants/ids.ts';

export default definePageLayout({
  universalIdentifier:IDS.LAYOUT_SUPPORT_CASE,
  name:'Conversation details',type:'RECORD_PAGE',objectUniversalIdentifier:IDS.CASE_OBJECT,
  tabs:[
    { universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_TAB_DETAILS,title:'Details',icon:'IconFileText',position:1,
      layoutMode:PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets:[
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_SUBJECT,title:'Subject',type:'FIELD',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_SUBJECT,fieldDisplayMode:'FIELD'}},
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_PERSON,title:'Person',type:'FIELD',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_PERSON,fieldDisplayMode:'CARD'}},
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_CHANNEL,title:'Channel',type:'FIELD',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_CHANNEL_INSTANCE,fieldDisplayMode:'CARD'}},
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_CATEGORY,title:'Category',type:'FIELD',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_CATEGORY_RELATION,fieldDisplayMode:'CARD'}},
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_TYPE,title:'Type',type:'FIELD',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_TYPE_RELATION,fieldDisplayMode:'CARD'}},
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_TAGS,title:'Tags',type:'FIELD',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_TAGS,fieldDisplayMode:'FIELD'}},
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_CUSTOM_TAGS,title:'Custom tags',type:'FIELD',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_CUSTOM_TAGS,fieldDisplayMode:'FIELD'}},
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_IDENTITY,title:'External identity',type:'FIELD',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_EXTERNAL_IDENTITY,fieldDisplayMode:'CARD'}},
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_STATUS,title:'Conversation status',type:'FIELD',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_STATUS,fieldDisplayMode:'FIELD'}},
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_RESOLUTION,title:'Operational outcome',type:'FIELD',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_RESOLUTION,fieldDisplayMode:'FIELD'}},
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_TECHNICAL,title:'Technical status',type:'FIELD',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_TECHNICAL_STATUS,fieldDisplayMode:'FIELD'}},
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_AUTOMATION,title:'Automation',type:'FIELD',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_AUTOMATION,fieldDisplayMode:'FIELD'}},
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_SUMMARY,title:'Summary',type:'FIELD',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_SUMMARY,fieldDisplayMode:'FIELD'}},
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_FOLLOWUP,title:'Follow-up',type:'FIELD',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_FOLLOW_UP,fieldDisplayMode:'FIELD'}},
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_FOLLOWUP_AT,title:'Next follow-up',type:'FIELD',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_FOLLOW_UP_AT,fieldDisplayMode:'FIELD'}},
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_LANGUAGE,title:'Language',type:'FIELD',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_LANGUAGE,fieldDisplayMode:'FIELD'}},
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_COMMENTS,title:'Comments',type:'FIELD',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_COMMENTS,fieldDisplayMode:'FIELD'}},
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_TRANSCRIPTION,title:'Transcript',type:'FIELD',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_TRANSCRIPTION,fieldDisplayMode:'FIELD'}},
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_RECORDING,title:'Recording',type:'FIELD',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_RECORDING,fieldDisplayMode:'FIELD'}},
      ]},
    { universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_TAB_THREAD,title:'Conversation',icon:'IconMessages',position:0,
      layoutMode:PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets:[
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_THREAD,title:'Sorted messages',type:'FRONT_COMPONENT',heightBehavior:'FIT_CONTENT',
         configuration:{configurationType:'FRONT_COMPONENT',frontComponentUniversalIdentifier:IDS.FRONT_CASE_TIMELINE}},
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_DETAIL_MESSAGES,title:'Linked messages (edit)',type:'FIELD',heightBehavior:'FIT_CONTENT',configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_MESSAGES,fieldDisplayMode:'TABLE'}},
      ]},
    { universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_TAB_EVAL,title:'Evaluations',icon:'IconClipboardCheck',position:2,
      layoutMode:PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets:[
        {universalIdentifier:IDS.LAYOUT_SUPPORT_CASE_WIDGET_EVAL,title:'Linked evaluations',type:'FIELD',
         configuration:{configurationType:'FIELD',fieldMetadataId:IDS.CASE_EVALUATIONS,fieldDisplayMode:'TABLE'}},
      ]},
  ],
});
