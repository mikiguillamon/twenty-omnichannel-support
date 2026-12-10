import { makeWidget, WIDGET_LABELS, type DashboardWidget, type WidgetKind } from './dashboard-model.ts';
import { fieldLabel, type DashboardField, type DashboardSource } from './dashboard-metadata.ts';

export function referenceDates(fields: DashboardField[], kind: WidgetKind): DashboardField[] {
  return fields.filter(field => field.kind === 'dateTime' || (kind !== 'hour' && field.kind === 'date'));
}

function usingSource(widget: DashboardWidget, source: DashboardSource): DashboardWidget {
  const fields = [...source.fields.values()];
  const dates = referenceDates(fields, widget.kind);
  const dateField = dates.find(field => field.key === widget.dateField)?.key ?? dates[0]?.key ?? '';
  const category = fields.find(field=>field.kind==='select') ?? fields.find(field=>field.kind==='boolean');
  const groupBy = source.fields.has(widget.groupBy) ? widget.groupBy
    : category?.key ?? source.labelField ?? fields.find(field=>field.kind==='text')?.key ?? fields[0]?.key ?? '';
  return { ...widget, dateField, groupBy };
}

function suggestedTitle(widget:DashboardWidget,source:DashboardSource):string {
  switch(widget.kind){
    case 'line': case 'area': return 'Evolución de '+source.label;
    case 'hour': return source.label+' por hora';
    case 'analysis': return 'Análisis de '+source.label;
    case 'answers': return widget.groupBy?fieldLabel(source,widget.groupBy):WIDGET_LABELS.answers;
    case 'bar': case 'donut': case 'table':
      return widget.groupBy ? source.label+' por '+fieldLabel(source,widget.groupBy) : source.label;
    case 'text': case 'shortcut': case 'links': return WIDGET_LABELS[widget.kind];
    default: return source.label;
  }
}

export function createWidgetDraft(kind:WidgetKind,source?:DashboardSource):DashboardWidget {
  const base=makeWidget(kind,source?.key??'supportCases');
  if(!source)return {...base,title:WIDGET_LABELS[kind]};
  const widget=usingSource(base,source);
  return {...widget,title:suggestedTitle(widget,source)};
}

export function changeWidgetGrouping(previous:DashboardWidget,groupBy:string,source:DashboardSource|undefined):DashboardWidget {
  const next={...previous,groupBy};
  if(source&&previous.title===suggestedTitle(previous,source))next.title=suggestedTitle(next,source);
  return next;
}

export function changeWidgetSource(previous:DashboardWidget,oldSource:DashboardSource|undefined,nextSource:DashboardSource):DashboardWidget {
  const next=createWidgetDraft(previous.kind,nextSource);
  const title=oldSource&&previous.title===suggestedTitle(previous,oldSource)?next.title:previous.title;
  return {...next,title,id:previous.id,position:previous.position,width:previous.width,height:previous.height,
    periodOverride:previous.periodOverride,compare:previous.compare,appearance:previous.appearance};
}
