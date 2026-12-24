import asyncio
import json
import logging
from typing import Any

from aiokafka import AIOKafkaConsumer, AIOKafkaProducer
from aiokafka.structs import OffsetAndMetadata, TopicPartition

from app.core.config import get_settings
from app.db.session import get_session_factory
from app.services.indexing_service import index_trend_chunks

logger = logging.getLogger(__name__)


async def _index_event(payload: dict[str, Any]) -> None:
    trend_id = payload.get("trendId")
    if type(trend_id) is not int or trend_id < 1:
        raise ValueError("Kafka indexing event must contain a positive integer trendId")

    settings = get_settings()
    session = get_session_factory()()
    try:
        result = await index_trend_chunks(
            db=session,
            settings=settings,
            trend_id=trend_id,
        )
        logger.info("Indexed trend id=%s result=%s", trend_id, result)
    finally:
        session.close()


async def run_worker() -> None:
    settings = get_settings()
    topics = [topic.strip() for topic in settings.kafka_topics.split(",") if topic.strip()]
    if not topics:
        raise ValueError("KAFKA_TOPICS must contain at least one topic")

    consumer = AIOKafkaConsumer(
        *topics,
        bootstrap_servers=settings.kafka_bootstrap_servers,
        group_id=settings.kafka_group_id,
        enable_auto_commit=False,
        auto_offset_reset="earliest",
        max_poll_interval_ms=900_000,
    )
    producer = AIOKafkaProducer(bootstrap_servers=settings.kafka_bootstrap_servers)
    await producer.start()
    try:
        await consumer.start()
        try:
            logger.info(
                "AI indexer consuming topics=%s group=%s",
                topics,
                settings.kafka_group_id,
            )

            async for message in consumer:
                raw_payload = message.value or b""
                last_error: Exception | None = None
                for attempt in range(1, settings.kafka_max_retries + 1):
                    try:
                        payload = json.loads(raw_payload)
                        if not isinstance(payload, dict):
                            raise ValueError("Kafka indexing event payload must be a JSON object")
                        await _index_event(payload)
                        last_error = None
                        break
                    except Exception as exc:
                        last_error = exc
                        logger.exception(
                            "Indexing event failed topic=%s partition=%s offset=%s attempt=%s/%s",
                            message.topic,
                            message.partition,
                            message.offset,
                            attempt,
                            settings.kafka_max_retries,
                        )
                        if attempt < settings.kafka_max_retries:
                            await asyncio.sleep(min(2 ** (attempt - 1), 30))

                if last_error is not None:
                    dead_letter = {
                        "originalTopic": message.topic,
                        "partition": message.partition,
                        "offset": message.offset,
                        "key": message.key.decode("utf-8", errors="replace") if message.key else None,
                        "payload": raw_payload.decode("utf-8", errors="replace"),
                        "error": f"{type(last_error).__name__}: {last_error}",
                    }
                    await producer.send_and_wait(
                        f"{message.topic}.DLT",
                        key=message.key,
                        value=json.dumps(dead_letter).encode("utf-8"),
                    )
                    logger.error(
                        "Moved failed indexing event to dead-letter topic=%s.DLT offset=%s",
                        message.topic,
                        message.offset,
                    )

                partition = TopicPartition(message.topic, message.partition)
                await consumer.commit({
                    partition: OffsetAndMetadata(message.offset + 1, "")
                })
        finally:
            await consumer.stop()
    finally:
        await producer.stop()


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    asyncio.run(run_worker())


if __name__ == "__main__":
    main()
