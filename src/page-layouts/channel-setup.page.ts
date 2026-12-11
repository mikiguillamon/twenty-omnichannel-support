import { definePageLayout, PageLayoutTabLayoutMode } from 'twenty-sdk/define';
import { IDS } from '../constants/ids.ts';
export default definePageLayout({
  universalIdentifier:IDS.LAYOUT_CHANNEL_SETUP,
  name:'Channel settings',
  type:'STANDALONE_PAGE',
  tabs:[{
    universalIdentifier:IDS.LAYOUT_CHANNEL_SETUP_TAB,
    title:'Channels',
    position:0,
    icon:'IconPlug',
    layoutMode:PageLayoutTabLayoutMode.VERTICAL_LIST,
    widgets:[
      {universalIdentifier:IDS.LAYOUT_CHANNEL_SETUP_WIDGET_FORM,title:'Setup and activation',type:'FRONT_COMPONENT',heightBehavior:'FIT_CONTENT',
        configuration:{configurationType:'FRONT_COMPONENT',frontComponentUniversalIdentifier:IDS.FRONT_CHANNEL_SETUP}},
      {universalIdentifier:IDS.LAYOUT_CHANNEL_SETUP_WIDGET_TABLE,title:'Channel table',type:'RECORD_TABLE',heightBehavior:'FIT_CONTENT',
        configuration:{configurationType:'RECORD_TABLE',viewUniversalIdentifier:IDS.VIEW_CHANNELS,recordLimit:25,isUIEditable:true}},
    ],
  },{
    universalIdentifier: IDS.LAYOUT_CHANNEL_POLICIES_TAB,
    title: 'Case management', position: 1, icon: 'IconMessages',
    layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
    widgets: [{
      universalIdentifier: IDS.LAYOUT_CHANNEL_POLICIES_WIDGET,
      title: 'Channel rules', type: 'FRONT_COMPONENT', heightBehavior: 'FIT_CONTENT',
      configuration: {configurationType: 'FRONT_COMPONENT', frontComponentUniversalIdentifier: IDS.FRONT_CHANNEL_POLICIES},
    }],
  }],
});
