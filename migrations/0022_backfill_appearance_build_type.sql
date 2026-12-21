-- Custom SQL migration file, put your code below! --
-- CLUBS-107: fill every stored Appearance's Build Type from the Raw Payload
-- its Match was first parsed from, as the Poll now does for new Matches. A
-- player without a plain whole number is left null, as `toBuildType` does.
UPDATE `appearances`
SET `build_type` = CAST(`source`.`build_type` AS INTEGER)
FROM (
  SELECT
    `matches`.`match_id` AS `match_id`,
    `player`.`key` AS `player_id`,
    json_extract(`player`.`value`, '$.archetypeid') AS `build_type`
  FROM `matches`
    JOIN `raw_payloads` AS `payload` ON `payload`.`id` = `matches`.`raw_payload_id`,
    json_each(`payload`.`body`) AS `match`,
    json_each(`match`.`value`, '$.players') AS `club`,
    json_each(`club`.`value`) AS `player`
  WHERE json_valid(`payload`.`body`)
    AND json_extract(`match`.`value`, '$.matchId') = `matches`.`match_id`
) AS `source`
WHERE `appearances`.`match_id` = `source`.`match_id`
  AND `appearances`.`player_id` = `source`.`player_id`
  AND `appearances`.`build_type` IS NULL
  AND `source`.`build_type` GLOB '[1-9]*'
  AND `source`.`build_type` NOT GLOB '*[^0-9]*'
  AND length(`source`.`build_type`) <= 4;
