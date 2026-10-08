param()
$ErrorActionPreference='Stop'
$taskProject=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskState=Get-Content -LiteralPath (Join-Path $taskProject '.data\local-runtime\state.json') -Raw | ConvertFrom-Json
if($taskState.phase -ne 'running'){throw 'Runtime is not ready'}
$taskController=Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskState.pid)
$taskRuntime=Join-Path $PSScriptRoot 'energy-local-runtime.ts'
if(-not $taskController -or $taskController.Name -ne 'node.exe' -or $taskController.CommandLine.IndexOf($taskRuntime,[StringComparison]::OrdinalIgnoreCase) -lt 0){throw 'Stale controller PID'}
$taskOwner=Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskController.ParentProcessId)
if(-not $taskOwner -or $taskOwner.Name -ne 'WmiPrvSE.exe'){throw 'Controller was not started by the independent Windows process provider'}
[pscustomobject]@{Service='controller';Pid=$taskState.pid;ParentName=$taskOwner.Name;ParentPid=$taskOwner.ProcessId}|ConvertTo-Json -Compress
foreach($taskService in $taskState.services.PSObject.Properties){
 $taskChild=Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskService.Value)
 if(-not $taskChild -or $taskChild.ParentProcessId -ne $taskState.pid){throw ($taskService.Name+' is not owned by the independent controller')}
 [pscustomobject]@{Service=$taskService.Name;Pid=$taskService.Value;ParentPid=$taskChild.ParentProcessId}|ConvertTo-Json -Compress
}
# Node/libuv owns a separate job for its children. Job membership alone does not indicate a caller dependency.
Write-Output 'Independent controller and service ownership checks passed.'
