param(
 [ValidateSet('Start','Status','Stop','Backup','RestoreTest')][string]$Action='Status',
 [switch]$External,[switch]$WithoutUpdates,[string]$BackupDirectory,[string]$TestDatabase
)
$ErrorActionPreference='Stop'
$taskProject=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskWork=Split-Path $taskProject -Parent
$taskNode=if(Test-Path -LiteralPath 'E:\node.js\node.exe'){'E:\node.js\node.exe'}else{(Get-Command node.exe -ErrorAction Stop).Source}
$taskRuntime=Join-Path $PSScriptRoot 'energy-local-runtime.ts'
if($Action -eq 'Start'){
 $taskStateFile=Join-Path $taskProject '.data\local-runtime\state.json'
 if(Test-Path -LiteralPath $taskStateFile){
  $taskState=Get-Content -LiteralPath $taskStateFile -Raw | ConvertFrom-Json
  if($taskState.phase -in @('running','starting','stopping')){
   $taskProcess=Get-CimInstance Win32_Process -Filter ("ProcessId="+$taskState.pid)
   if($taskProcess -and $taskProcess.CommandLine -like ('*'+$taskRuntime+'*')){
    Write-Output ("Already active: "+$taskState.phase+" "+$taskState.url)
    return
   }
  }
 }
 # WMI starts the controller outside the caller's Windows job; no boot trigger or service is installed.
 $taskCommand='"'+$taskNode+'" "'+$taskRuntime+'" run'
 if($External){$taskCommand+=' --external'}
 if($WithoutUpdates){$taskCommand+=' --without-updates'}
 $taskStartup=New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ShowWindow=[uint16]0}
 $taskLaunch=Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{CommandLine=$taskCommand;CurrentDirectory=$taskProject;ProcessStartupInformation=$taskStartup}
 if($taskLaunch.ReturnValue -ne 0){throw ('Independent startup failed, Windows code '+$taskLaunch.ReturnValue)}
 Write-Output ('Independent background controller started: '+$taskLaunch.ProcessId)
 Write-Output 'Startup requested. Use Status to see readiness and the current address.'
}elseif($Action -eq 'RestoreTest'){
 if(!$BackupDirectory -or !$TestDatabase){throw 'Provide BackupDirectory and a new TestDatabase ending in _test'}
 & $taskNode $taskRuntime 'restore-test' $BackupDirectory $TestDatabase
 if($LASTEXITCODE -ne 0){throw 'Restore test failed'}
}else{
 $taskCommand=if($Action -eq 'Status'){'status'}elseif($Action -eq 'Stop'){'stop'}else{'backup'}
 & $taskNode $taskRuntime $taskCommand
 if($LASTEXITCODE -ne 0){throw 'Local control action failed'}
}
