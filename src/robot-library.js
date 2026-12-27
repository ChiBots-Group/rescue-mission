'use strict';

const robotRecordValidator = typeof module === 'object' ? require('./content.js').validateRecord : validateRecord;
const robotZip = typeof module === 'object' ? require('./mission-zip.js') : { writeMissionZip, readMissionZip };

function validateRobotProfile(robot, customOnly = false) {
  if (!robot || robot.kind !== 'robot' || robot.formatVersion !== 1 ||
      typeof robot.id !== 'string' || !/^(?:core\/[a-z0-9-]+|user-robot\/robot-[1-9][0-9]*)$/.test(robot.id) ||
      (customOnly && !robot.id.startsWith('user-robot/'))) throw Error('Invalid robot identity.');
  robotRecordValidator(robot);
  if (!robot.title?.trim() || robot.title.length > 80 ||
      robot.radius < .05 || robot.radius > .45 || robot.speed < .1 || robot.speed > 5 ||
      robot.turnSpeed < .1 || robot.turnSpeed > 8 ||
      !Number.isFinite(robot.gripperReach) || robot.gripperReach < 0 || robot.gripperReach > 3) {
    throw Error('Robot values are outside the supported ranges.');
  }
  return robot;
}

function missionRobotProfiles(mission) {
  const robots = mission.customRobots ?? [];
  if (!Array.isArray(robots) || robots.length > 12) throw Error('A mission can contain up to 12 custom robots.');
  const byId = new Map();
  for (const robot of robots) {
    validateRobotProfile(robot, true);
    if (byId.has(robot.id)) throw Error('Duplicate custom robot.');
    byId.set(robot.id, robot);
  }
  return byId;
}

function robotTransfer(robot) {
  validateRobotProfile(robot);
  return { format: 'chibots-robot-v1', robot: structuredClone(robot) };
}

function readRobotTransfer(value) {
  if (value?.format !== 'chibots-robot-v1') throw Error('Unsupported robot file.');
  return structuredClone(validateRobotProfile(value.robot));
}

function writeRobotZip(robot) {
  return robotZip.writeMissionZip(new Map([['robot.json', new TextEncoder().encode(JSON.stringify(robotTransfer(robot), null, 2))]]));
}

function readRobotZip(bytes) {
  const files = robotZip.readMissionZip(bytes);
  const json = files.get('robot.json');
  if (files.size !== 1 || !json || json.length > 65536) throw Error('Invalid robot ZIP.');
  return readRobotTransfer(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(json)));
}

if (typeof module === 'object') module.exports = { validateRobotProfile, missionRobotProfiles, robotTransfer, readRobotTransfer, writeRobotZip, readRobotZip };
