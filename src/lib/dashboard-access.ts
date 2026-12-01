import { MetadataApiClient } from 'twenty-client-sdk/metadata';
import { IDS } from '../constants/ids.ts';

/** Use the current member's effective permissions, never the application's role. */
export async function canManageDashboardDefinitions(client:Pick<MetadataApiClient,'query'>=new MetadataApiClient()):Promise<boolean>{
  const response=await client.query({
    currentUser:{currentUserWorkspace:{permissionFlags:true,objectPermissions:{
      objectMetadataId:true,canReadObjectRecords:true,canUpdateObjectRecords:true,restrictedFields:true,
    }}},
    objects:{
      __args:{filter:{universalIdentifier:{in:[IDS.DASHBOARD_OBJECT]}},paging:{first:2}},
      edges:{node:{id:true,universalIdentifier:true,isActive:true,fieldsList:{id:true,name:true,isActive:true}}},
    },
  });
  const workspace=response.currentUser?.currentUserWorkspace;
  if(!workspace?.permissionFlags?.includes('APPLICATIONS')||!Array.isArray(workspace.objectPermissions))return false;
  const objects=response.objects.edges.map(edge=>edge.node).filter(node=>node.universalIdentifier===IDS.DASHBOARD_OBJECT&&node.isActive);
  if(objects.length!==1)return false;
  const object=objects[0];
  const permission=workspace.objectPermissions.find(row=>row.objectMetadataId===object.id);
  if(permission?.canReadObjectRecords!==true||permission.canUpdateObjectRecords!==true)return false;
  const restrictions=permission.restrictedFields&&typeof permission.restrictedFields==='object'
    ?permission.restrictedFields as Record<string,{canRead?:boolean;canUpdate?:boolean}|undefined>:{};
  return ['dashboardKey','configJson','enabled'].every(name=>{
    const field=object.fieldsList.find(field=>field.name===name&&field.isActive!==false);
    return Boolean(field&&restrictions[field.id]?.canRead!==false&&restrictions[field.id]?.canUpdate!==false);
  });
}
